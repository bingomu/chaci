import assert from "node:assert/strict";
import test from "node:test";
import {
  buildAIRequest, createDefaultAIProviderConfig, discoverAIModels, normalizeAIProviderSettings,
  polishPromptWithRemoteAI, selectRecommendedAIModel, usesOfficialDeepSeek,
} from "../src/lib/chaci/ai-provider.ts";

test("新装首选 Flash，沿用已保存、仍可用的模型", () => {
  const { model } = createDefaultAIProviderConfig("deepseek");
  const models = ["deepseek-v4-pro", "deepseek-v4-flash", "deepseek-flash"];
  assert.equal(model, "deepseek-flash");
  assert.equal(selectRecommendedAIModel("deepseek", models), model);
  const previous = normalizeAIProviderSettings({ providers: { deepseek: { model: models[1] } } });
  assert.equal(selectRecommendedAIModel("deepseek", models, previous.providers.deepseek.model), models[1]);
});

test("思考开关和推理强度按 Chat Completions 协议分别传递", () => {
  const config = { ...createDefaultAIProviderConfig("deepseek"), apiKey: "example" };
  for (const thinking of ["enabled", "disabled"]) {
    const request = buildAIRequest("deepseek", { ...config, thinking, reasoningEffort: "high" }, "示例");
    assert.equal(request.url, "https://api.deepseek.com/chat/completions");
    const body = JSON.parse(request.init.body);
    assert.deepEqual(body.thinking, { type: thinking });
    assert.equal(body.reasoning_effort, thinking === "enabled" ? "high" : undefined);
  }
});

test("开通提示仅适用于官方 DeepSeek 的 HTTPS 地址", () => {
  assert.ok(usesOfficialDeepSeek("deepseek", "https://api.deepseek.com/v1"));
  for (const url of ["", "http://api.deepseek.com", "https://api.deepseek.com.example.org"]) {
    assert.ok(!usesOfficialDeepSeek("deepseek", url));
  }
  assert.ok(!usesOfficialDeepSeek("custom", "https://api.deepseek.com"));
});

test("模拟模型列表及生成失败，检查服务商错误提示", async () => {
  const config = { ...createDefaultAIProviderConfig("deepseek"), apiKey: "example" };
  for (const [code, message] of [[401, /复制完整的 API Key/], [402, /账户余额不足/], [429, /请求过于频繁/]]) {
    const localResponse = async () => Response.json({ error: { message: "example" } }, { status: code });
    await assert.rejects(discoverAIModels("deepseek", config, localResponse), message);
    await assert.rejects(polishPromptWithRemoteAI("deepseek", config, "示例", localResponse), message);
    await assert.rejects(polishPromptWithRemoteAI("custom", config, "示例", localResponse), /^Error: example$/);
  }
});
