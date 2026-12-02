import {
  CREATIVE_CATEGORIES,
  normalizeAssistance,
  type CreativeProfile,
} from "../../src/lib/chaci/creative-assistant";
import type { ChaciStore } from "../../src/lib/chaci/types";
import { MAX_CREATIVE_PROFILES } from "../../src/lib/chaci/creative-presets";

const escape = (v: string) =>
  v.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
export function renderCreativeOptions(
  root: HTMLElement,
  store: ChaciStore,
  section: "inspiration" | "recommendations",
  save: () => Promise<void>,
  notify: (message: string) => void,
) {
  const settings = store.settings.assistance;
  let selectedId = settings.activeProfileId;
  const options = () =>
    settings.profiles
      .map((p) => `<option value="${escape(p.id)}">${escape(p.name)}</option>`)
      .join("");
  root.innerHTML =
    section === "inspiration"
      ? `
    <section class="ext-card creative-card"><h2>场景技能</h2><p>点击悬浮窗场景技能按钮，生成具体创意或适用于当前 Skill 的工作提示词。复用已激活模型；默认输出简体中文，可在模型服务中切换。</p>
    <div class="creative-profile-picker"><label>编辑创作方案<select id="creative-profile">${options()}</select></label><button type="button" class="ext-button" id="new-creative-profile">＋ 新方案</button></div>
    <p>内置内容创作、漫剧短剧、小说、AI 应用四套可编辑方案。前三套生成创意，AI 应用生成查漏补缺的工作提示词。选好后点击「设为默认方案」，或在下方绑定到指定站点；仅切换此处选项不会改变当前默认。</p>
    <form id="creative-form" class="ai-form-grid">
      <label class="ai-field"><span>方案名称</span><input name="name" required maxlength="80"></label>
      <label class="ai-field"><span>创作分类</span><select name="category">${Object.entries(
        CREATIVE_CATEGORIES,
      )
        .map(([id, label]) => `<option value="${id}">${label}</option>`)
        .join("")}</select></label>
      <label class="ai-field"><span>创作类型（可留空）</span><input name="creativeType" maxlength="160" placeholder="例如：AI 漫剧、60 秒短片、小红书图文"></label>
      <label class="ai-field"><span>灵感侧重（可留空）</span><input name="focus" maxlength="160" placeholder="例如：高概念、角色冲突、视觉反转"></label>
      <label class="ai-field full"><span>补充要求 / Skill 使用规则</span><textarea name="requirements" maxlength="2000" rows="4" placeholder="例如：单场景、两个人物、低成本。也可填写已选 Skill 要求的输出结构。"></textarea><small>网页中仅识别到 Skill 名称时，不会假装知道完整规则；可在这里补充。</small></label>
      <label class="ai-field full"><span>生成内容</span><select name="outputMode"><option value="auto">自动判断：结合 Skill 和草稿</option><option value="idea">创意灵感：具体想法与创作切入点</option><option value="prompt">工作提示词：目标、约束与交付要求</option></select><small>没有锁定方向时按页面上下文探索；页面也无法识别时才跨领域随机。</small></label>
      <div class="creative-actions full"><button class="ext-button primary" type="submit">保存方案</button><button class="ext-button" type="button" id="activate-profile">设为默认方案</button><button class="ext-button" type="button" id="delete-profile">删除方案</button><span id="creative-profile-status"></span></div>
    </form></section>
  `
      : `
    <section class="ext-card creative-card"><h2>输入推荐</h2><p>依据当前网站、已选 Skill 和输入内容，停顿后展示一条建议。点击「接受」或按 Alt+Enter（Mac：Option+Enter），Esc 忽略；不自动发送，Tab 不用于接受推荐。</p>
    <p>保存后回到已启用插词的网站，聚焦输入框：至少输入 6 个字并把光标放在末尾，停顿约 0.8 秒。仅预设模式不需要 AI 模型；未识别任务时可在灵感配置中绑定创作方案。AI 模式需要当前模型可用，本地模型请先在模型服务中测试并完成下载。</p>
    <form id="recommendation-form" class="ai-form-grid"><label class="creative-checkbox full"><input type="checkbox" name="enabled" ${store.settings.autocompleteEnabled ? "checked" : ""}>开启输入推荐</label>
    <label class="ai-field full"><span>推荐方式</span><select name="mode"><option value="preset">仅预设：本地筛选，不发送给模型</option><option value="mixed">预设优先 + AI 补全</option><option value="ai">AI 补全</option></select></label>
    <p class="ai-privacy-note full">选择 AI 模式并保存，即允许在输入停顿后，将当前草稿、站点主机名、编辑区附近已选 Skill / 模式、创作方案及候选词条标题与部分正文交给已激活模型。不会读取整段聊天记录。远程模型可能产生调用费用；可按站点关闭。</p>
    <div class="creative-actions full"><button type="submit" class="ext-button primary">保存推荐设置</button><span>输入法、原生菜单、___ 空位跳转优先。</span></div></form></section>`;
  const ruleCard = document.createElement("section");
  ruleCard.className = "ext-card creative-card";
  ruleCard.innerHTML = `<h2>站点创作规则</h2><p>不同网站可绑定不同方案。选中 Skill 读取范围仅限当前输入区域；高级选择器也不会扫描整页聊天。</p><div id="creative-rules"></div>
    <form id="creative-rule-form" class="ai-form-grid">
    <label class="ai-field"><span>站点域名</span><input name="host" required placeholder="填写实际访问的网站域名"></label>
    <label class="ai-field"><span>默认创作方案</span><select name="profileId"><option value="">跟随全局默认方案</option>${options()}</select></label>
    <label class="creative-checkbox full"><input name="recommendations" type="checkbox" checked>允许此站点输入推荐（仍受总开关控制）</label>
    <details class="full"><summary>高级：选中 Skill 的识别方式</summary><label class="ai-field"><span>CSS 选择器（可留空）</span><input name="skillSelector" maxlength="300" placeholder="例如：[data-selected-skill]"><small>只匹配已选标签，不要匹配所有可选 Skill；自动识别失败时才需要填写。仅保存识别规则，不授予站点访问权限。</small></label></details>
    <div class="creative-actions full"><button class="ext-button" type="submit">保存站点规则</button></div></form>`;
  root.append(ruleCard);
  const guarded = async (work: () => Promise<void>) => {
    try {
      await work();
    } catch {
      notify("保存失败，请重试；原有配置未清空");
    }
  };
  const profileForm = root.querySelector<HTMLFormElement>("#creative-form");
  const picker = root.querySelector<HTMLSelectElement>("#creative-profile");
  function loadProfile() {
    const p = settings.profiles.find((x) => x.id === selectedId)!;
    if (!profileForm || !picker) return;
    picker.innerHTML = options();
    picker.value = selectedId;
    for (const name of [
      "name",
      "category",
      "creativeType",
      "focus",
      "requirements",
      "outputMode",
    ] as const)
      (profileForm.elements.namedItem(name) as HTMLInputElement).value = p[name];
    root.querySelector("#creative-profile-status")!.textContent =
      p.id === settings.activeProfileId ? "当前默认方案" : "";
  }
  loadProfile();
  picker?.addEventListener("change", () => {
    selectedId = picker.value;
    loadProfile();
  });
  root.querySelector("#new-creative-profile")?.addEventListener("click", () => {
    if (settings.profiles.length >= MAX_CREATIVE_PROFILES)
      return notify(`最多保存 ${MAX_CREATIVE_PROFILES} 个方案`);
    const p: CreativeProfile = {
      id: crypto.randomUUID(),
      name: "新创作方案",
      category: "auto",
      creativeType: "",
      focus: "",
      requirements: "",
      outputMode: "auto",
    };
    settings.profiles.push(p);
    selectedId = p.id;
    loadProfile();
  });
  profileForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    void guarded(async () => {
      const data = new FormData(profileForm);
      const p = settings.profiles.find((x) => x.id === selectedId)!;
      Object.assign(p, Object.fromEntries(data));
      await save();
      loadProfile();
      const rulePicker = root.querySelector<HTMLSelectElement>(
        '#creative-rule-form [name="profileId"]',
      )!;
      rulePicker.innerHTML = '<option value="">跟随全局默认方案</option>' + options();
      notify("创作方案已保存");
    });
  });
  root.querySelector("#activate-profile")?.addEventListener("click", () => {
    if (!profileForm?.reportValidity()) return;
    void guarded(async () => {
      Object.assign(
        settings.profiles.find((x) => x.id === selectedId)!,
        Object.fromEntries(new FormData(profileForm)),
      );
      settings.activeProfileId = selectedId;
      await save();
      loadProfile();
      notify("已保存并设为默认创作方案");
    });
  });
  root.querySelector("#delete-profile")?.addEventListener("click", () => {
    if (settings.profiles.length <= 1) return notify("至少保留一个创作方案");
    if (!confirm("删除此创作方案？绑定该方案的站点将跟随全局默认方案。")) return;
    void guarded(async () => {
      settings.profiles = settings.profiles.filter((p) => p.id !== selectedId);
      settings.sites.forEach((r) => {
        if (r.profileId === selectedId) r.profileId = "";
      });
      if (settings.activeProfileId === selectedId)
        settings.activeProfileId = settings.profiles[0].id;
      await save();
      renderCreativeOptions(root, store, section, save, notify);
    });
  });
  const recommendationForm = root.querySelector<HTMLFormElement>("#recommendation-form");
  if (recommendationForm) {
    (recommendationForm.elements.namedItem("mode") as HTMLSelectElement).value =
      settings.recommendationMode;
    recommendationForm.addEventListener("submit", (event) => {
      event.preventDefault();
      void guarded(async () => {
        store.settings.autocompleteEnabled = (
          recommendationForm.elements.namedItem("enabled") as HTMLInputElement
        ).checked;
        settings.recommendationMode = (
          recommendationForm.elements.namedItem("mode") as HTMLSelectElement
        ).value as typeof settings.recommendationMode;
        await save();
        notify("输入推荐设置已保存");
      });
    });
  }
  const ruleForm = root.querySelector<HTMLFormElement>("#creative-rule-form")!;
  function listRules() {
    root.querySelector("#creative-rules")!.innerHTML = settings.sites
      .map(
        (r, i) =>
          `<div class="creative-rule"><span><b>${escape(r.host)}</b> · ${escape(settings.profiles.find((p) => p.id === r.profileId)?.name ?? "跟随默认")} · ${r.recommendations ? "允许推荐" : "关闭推荐"}</span><button type="button" class="ext-button" data-edit-rule="${i}">编辑</button><button type="button" class="ext-button" data-delete-rule="${i}">移除</button></div>`,
      )
      .join("");
    root.querySelectorAll<HTMLButtonElement>("[data-edit-rule]").forEach((b) =>
      b.addEventListener("click", () => {
        const r = settings.sites[Number(b.dataset.editRule)];
        for (const key of ["host", "profileId", "skillSelector"] as const)
          (ruleForm.elements.namedItem(key) as HTMLInputElement).value = r[key];
        (ruleForm.elements.namedItem("recommendations") as HTMLInputElement).checked =
          r.recommendations;
      }),
    );
    root.querySelectorAll<HTMLButtonElement>("[data-delete-rule]").forEach((b) =>
      b.addEventListener(
        "click",
        () =>
          void guarded(async () => {
            settings.sites.splice(Number(b.dataset.deleteRule), 1);
            await save();
            listRules();
          }),
      ),
    );
  }
  listRules();
  ruleForm.addEventListener("submit", (event) => {
    event.preventDefault();
    void guarded(async () => {
      const data = new FormData(ruleForm);
      let host = String(data.get("host")).trim();
      try {
        host = new URL(host.includes("://") ? host : `https://${host}`).hostname
          .toLowerCase()
          .replace(/^www\./, "");
      } catch {
        return notify("请填写有效的域名");
      }
      if (!/^[a-z0-9.-]+$/i.test(host)) return notify("请填写有效的域名");
      const skillSelector = String(data.get("skillSelector")).trim();
      try {
        if (skillSelector) document.createElement("div").querySelector(skillSelector);
      } catch {
        return notify("CSS 选择器格式有误，请检查");
      }
      const rule = {
        host,
        profileId: String(data.get("profileId")),
        recommendations: data.get("recommendations") === "on",
        skillSelector,
      };
      settings.sites = [...settings.sites.filter((r) => r.host !== host), rule];
      settings.sites = normalizeAssistance(settings).sites;
      await save();
      listRules();
      notify("站点创作规则已保存");
    });
  });
}
