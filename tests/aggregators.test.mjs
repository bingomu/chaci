import assert from "node:assert/strict";
import test from "node:test";
import { buildAIModelListRequest, buildAIRequest, createDefaultAIProviderConfig } from "../src/lib/chaci/ai-provider.ts";

for (const [name, provider, baseUrl] of [
  ["OpenRouter", "openrouter", "https://openrouter.ai/api/v1"],
  ["硅基流动中国站", "custom", "https://api.siliconflow.cn/v1"],
]) {
  test(`${name} 使用聚合平台的密钥、模型列表和生成地址`, () => {
    const config = { ...createDefaultAIProviderConfig(provider), apiKey: "example", model: "example" };
    if (provider === "custom") config.baseUrl = baseUrl;
    const list = buildAIModelListRequest(provider, config);
    assert.equal(list.url, baseUrl + "/models");
    const completion = buildAIRequest(provider, config, "测试");
    assert.equal(completion.url, baseUrl + "/chat/completions");
    for (const request of [list, completion]) {
      assert.equal(new Headers(request.init.headers).get("authorization"), "Bearer example");
      assert.equal(new URL(request.url).search, "");
    }
  });
}
