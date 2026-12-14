// Author CLI only. Never read an endpoint or a model name from the content.
import { wishPrompt, wishRequest, readWishDraft } from "@island/contracts";
export function localWish(env = process.env) {
  if (env.ISLAND_WISH_ENABLED !== "true" || env.TEXT_PROVIDER !== "local")
    return;
  const model = env.LOCAL_TEXT_MODEL || "";
  const url = new URL(env.LOCAL_TEXT_URL || "http://127.0.0.1:11434/v1");
  if (
    !/^https?:$/.test(url.protocol) ||
    !["127.0.0.1", "[::1]", "localhost"].includes(url.hostname) ||
    url.search ||
    url.hash ||
    url.username ||
    url.password ||
    !/^[a-zA-Z0-9][a-zA-Z0-9_./:-]{0,119}$/.test(model) ||
    /[:-]cloud$/i.test(model)
  )
    throw Error("本机许愿只支持回环地址和已安装的本地模型");
  let busy = false;
  return {
    label: "本机模型 · " + model,
    async generate(data) {
      if (busy) throw Error("已有任务");
      const { messages, temperature, maxTokens, responseFormat } = wishPrompt(
        wishRequest.parse(data),
      );
      busy = true;
      try {
        const r = await fetch(
          url.href.replace(/\/+$/, "") + "/chat/completions",
          {
            redirect: "error",
            method: "POST",
            signal: AbortSignal.timeout(30000),
            headers: {
              "content-type": "application/json",
              ...(env.LOCAL_TEXT_TOKEN
                ? { authorization: "Bearer " + env.LOCAL_TEXT_TOKEN }
                : {}),
            },
            body: JSON.stringify({
              model,
              messages,
              temperature,
              max_tokens: maxTokens,
              response_format: responseFormat,
            }),
          },
        );
        if (!r.ok) throw Error("模型未响应");
        return readWishDraft(
          (await r.json()).choices[0].message.content,
          data.draft,
        );
      } finally {
        busy = false;
      }
    },
  };
}
