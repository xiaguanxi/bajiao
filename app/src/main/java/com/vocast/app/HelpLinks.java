package com.vocast.app;

/** Fixed official help destinations; never navigate the privileged WebView off-app. */
final class HelpLinks {
    static String url(String id) {
        switch(id) {
            case "keys": return "https://platform.xiaomimimo.com/#/console/api-keys";
            case "account": return "https://id.mi.com/";
            case "docs": return "https://mimo.mi.com/docs/zh-CN/quick-start/summary/first-api-call";
            case "pricing": return "https://mimo.mi.com/docs/zh-CN/price/pay-as-you-go";
            case "minimax_keys": return "https://platform.minimaxi.com/user-center/basic-information/interface-key";
            case "minimax_docs": return "https://platform.minimaxi.com/document/T2A%20V2";
            case "minimax_pricing": return "https://platform.minimaxi.com/document/Price";
            case "deepseek_keys": return "https://platform.deepseek.com/api_keys";
            case "qwen_keys": return "https://bailian.console.aliyun.com/?apiKey=1#/api-key";
            case "zhipu_keys": return "https://open.bigmodel.cn/usercenter/apikeys";
            case "moonshot_keys": return "https://platform.moonshot.cn/console/api-keys";
            case "openai_keys": return "https://platform.openai.com/api-keys";
            case "anthropic_keys": return "https://console.anthropic.com/settings/keys";
            case "gemini_keys": return "https://aistudio.google.com/apikey";
            case "openrouter_keys": return "https://openrouter.ai/keys";
            default: throw new IllegalArgumentException("未知的帮助链接");
        }
    }
}
