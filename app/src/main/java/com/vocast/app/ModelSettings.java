package com.vocast.app;

import java.net.URL;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import org.json.JSONArray;
import org.json.JSONObject;

/** Validation shared by saved model configurations and temporary draft tests. */
final class ModelSettings {
    static final String[] FIELDS={"llmBase","llmModel","llmProtocol","llmProvider","llmProviderName","llmModels","llmProfiles"};
    static final String[] TTS_FIELDS={"ttsProvider","ttsProviderName","ttsProtocol","ttsBase","ttsModel","ttsModels","ttsProfiles"};
    static final String MIMO_TTS_BASE="https://api.xiaomimimo.com/v1";
    static final String MINIMAX_TTS_BASE="https://api.minimaxi.com/v1";

    static String base(String value) throws Exception {
        String base=value.trim().replaceAll("/+$", "");
        URL url=new URL(base);
        if(!"https".equals(url.getProtocol())||url.getHost().isEmpty()||url.getUserInfo()!=null||url.getQuery()!=null||url.getRef()!=null)
            throw new Exception("请输入不含账号、查询参数和片段的 HTTPS 服务地址");
        return base;
    }
    static int timeout(JSONObject settings,String key,int fallback,int min,int max) throws Exception {
        if(!settings.has(key))return fallback*1000;
        String raw=String.valueOf(settings.get(key));
        if(!raw.matches("[0-9]+"))throw new Exception("请求超时必须为有效的整数秒数");
        long value;try{value=Long.parseLong(raw);}catch(NumberFormatException error){throw new Exception("请求超时超出允许范围");}
        if(value<min||value>max)throw new Exception("请求超时超出允许范围");
        return (int)value*1000;
    }
    static boolean protocol(String value){return "openai".equals(value)||"responses".equals(value)||"anthropic".equals(value);}
    static boolean llmProviderValid(String value){return value!=null&&value.matches("[a-z0-9][a-z0-9_-]{0,31}");}
    static String llmProvider(JSONObject settings){
        if(settings==null)return "other";
        String id=settings.optString("llmProvider","other").trim();
        return id.isEmpty()?"other":id;
    }
    static boolean ttsProviderValid(String value){return "mimo".equals(value)||"minimax".equals(value)||"other".equals(value);}
    static boolean ttsProtocol(String value){return "mimo".equals(value)||"minimax_t2a".equals(value);}
    static String ttsProvider(JSONObject settings){
        if(settings==null)return "mimo";
        String id=settings.optString("ttsProvider","mimo").trim();
        return id.isEmpty()?"mimo":id;
    }
    static String ttsDefaultProtocol(String provider){
        return "minimax".equals(provider)?"minimax_t2a":"mimo";
    }
    static String ttsDefaultBase(String provider){
        if("minimax".equals(provider))return MINIMAX_TTS_BASE;
        if("mimo".equals(provider))return MIMO_TTS_BASE;
        return "";
    }
    static String ttsEffectiveBase(JSONObject settings) throws Exception {
        String provider=ttsProvider(settings);
        String raw=settings==null?"":settings.optString("ttsBase","").trim();
        if(raw.isEmpty())raw=ttsDefaultBase(provider);
        return base(raw);
    }
    static String endpoint(JSONObject settings,boolean models) throws Exception {
        String root=base(settings.optString("llmBase")).replaceAll("/(chat/completions|responses|messages|models)$","");
        if(new URL(root).getPath().isEmpty()||("anthropic".equals(settings.optString("llmProtocol"))&&!root.matches(".*/v[0-9]+$")))root+="/v1";
        return root+(models?"/models":"anthropic".equals(settings.optString("llmProtocol"))?"/messages":"responses".equals(settings.optString("llmProtocol"))?"/responses":"/chat/completions");
    }
    static String ttsEndpoint(JSONObject settings,String path) throws Exception {
        String provider=ttsProvider(settings);
        String proto=settings==null||settings.optString("ttsProtocol","").trim().isEmpty()?ttsDefaultProtocol(provider):settings.optString("ttsProtocol").trim();
        if(!ttsProtocol(proto))throw new Exception("无效语音服务 API 格式");
        String root=ttsEffectiveBase(settings).replaceAll("/(chat/completions|t2a_v2|files/upload|voice_clone|voice_design|audio/speech)$","");
        if(new URL(root).getPath().isEmpty())root+="/v1";
        String suffix=path==null?"":path.trim();
        if(suffix.isEmpty())suffix="minimax_t2a".equals(proto)?"/t2a_v2":"/chat/completions";
        if(!suffix.startsWith("/")||suffix.contains("..")||suffix.contains("://")||suffix.contains("?")||suffix.contains("#")||!suffix.matches("/[A-Za-z0-9_./-]+"))
            throw new Exception("无效语音服务请求路径");
        return root+suffix;
    }
    static JSONArray headers(JSONArray rows) throws Exception {
        JSONArray result=new JSONArray();if(rows==null)return result;if(rows.length()>64)throw new Exception("自定义 Headers 最多添加 64 项");
        Set<String> names=new HashSet<>();
        for(int i=0;i<rows.length();i++){
            JSONObject row=rows.getJSONObject(i);String name=row.getString("name").trim(),value=row.getString("value"),lower=name.toLowerCase(Locale.ROOT);
            if(!name.matches("[!#$%&'*+.^_`|~0-9A-Za-z-]+"))throw new Exception("请填写有效的 Header 名称");
            if(Arrays.asList("host","content-length","connection","transfer-encoding","upgrade","expect","trailer","te").contains(lower))throw new Exception("不能自定义 Host、连接或请求长度相关的 Header");
            if(!names.add(lower))throw new Exception("Header 名称不能重复（不区分大小写）");
            for(int j=0;j<value.length();j++){char c=value.charAt(j);if(c!='\t'&&(c<32||c==127||c>255))throw new Exception("Header 值不能包含换行、控制字符或非 HTTP 字符");}
            result.put(new JSONObject().put("name",name).put("value",value));
        }return result;
    }
    static JSONObject llmEntry(JSONObject keys,String provider){
        String id=(provider==null||provider.trim().isEmpty())?"other":provider.trim();
        JSONObject providers=keys==null?null:keys.optJSONObject("llmProviders");
        JSONObject entry=providers==null?null:providers.optJSONObject(id);
        if(entry!=null)return entry;
        if(keys!=null&&(providers==null||id.equals(keys.optString("llmActiveProvider","other")))){
            boolean hasLegacy=!keys.optString("llmKey").isEmpty()||(keys.optJSONArray("llmHeaders")!=null&&keys.optJSONArray("llmHeaders").length()>0)||!keys.optString("llmBase").isEmpty();
            if(hasLegacy){
                try{
                    JSONObject legacy=new JSONObject();
                    if(!keys.optString("llmKey").isEmpty())legacy.put("key",keys.optString("llmKey"));
                    if(keys.optJSONArray("llmHeaders")!=null)legacy.put("headers",headers(keys.optJSONArray("llmHeaders")));
                    if(!keys.optString("llmBase").isEmpty())legacy.put("base",keys.optString("llmBase"));
                    return legacy;
                }catch(Exception ignored){}
            }
        }
        return new JSONObject();
    }
    static boolean llmConfigured(JSONObject keys,String provider){
        JSONObject entry=llmEntry(keys,provider);
        return !entry.optString("key").isEmpty()||(entry.optJSONArray("headers")!=null&&entry.optJSONArray("headers").length()>0);
    }
    static boolean llmKeyConfigured(JSONObject keys,String provider){
        return !llmEntry(keys,provider).optString("key").isEmpty();
    }
    static JSONArray llmHeaders(JSONObject keys,String provider) throws Exception {
        return headers(llmEntry(keys,provider).optJSONArray("headers"));
    }
    static JSONObject llmProvidersSummary(JSONObject keys) throws Exception {
        JSONObject out=new JSONObject();
        Set<String> ids=new LinkedHashSet<>();
        JSONObject stored=keys==null?null:keys.optJSONObject("llmProviders");
        if(stored!=null){for(Iterator<String> it=stored.keys();it.hasNext();)ids.add(it.next());}
        else if(keys!=null&&configured(keys)){ids.add(keys.optString("llmActiveProvider","other"));}
        for(String id:ids){
            JSONObject entry=llmEntry(keys,id);
            JSONObject item=new JSONObject()
                .put("configured",llmConfigured(keys,id))
                .put("keyConfigured",llmKeyConfigured(keys,id))
                .put("headers",headers(entry.optJSONArray("headers")));
            if(!entry.optString("base").isEmpty())item.put("base",entry.optString("base"));
            out.put(id,item);
        }
        return out;
    }
    static JSONObject ttsEntry(JSONObject keys,String provider){
        String id=(provider==null||provider.trim().isEmpty())?"mimo":provider.trim();
        JSONObject providers=keys==null?null:keys.optJSONObject("ttsProviders");
        JSONObject entry=providers==null?null:providers.optJSONObject(id);
        if(entry!=null)return entry;
        if("mimo".equals(id)&&keys!=null&&!keys.optString("ttsKey").isEmpty()){
            try{return new JSONObject().put("key",keys.optString("ttsKey")).put("base",MIMO_TTS_BASE);}catch(Exception ignored){}
        }
        return new JSONObject();
    }
    static boolean ttsConfigured(JSONObject keys,String provider){
        JSONObject entry=ttsEntry(keys,provider);
        return !entry.optString("key").isEmpty()||(entry.optJSONArray("headers")!=null&&entry.optJSONArray("headers").length()>0);
    }
    static boolean ttsKeyConfigured(JSONObject keys,String provider){
        return !ttsEntry(keys,provider).optString("key").isEmpty();
    }
    static JSONArray ttsHeaders(JSONObject keys,String provider) throws Exception {
        return headers(ttsEntry(keys,provider).optJSONArray("headers"));
    }
    static JSONObject ttsProvidersSummary(JSONObject keys) throws Exception {
        JSONObject out=new JSONObject();
        Set<String> ids=new LinkedHashSet<>(Arrays.asList("mimo","minimax"));
        JSONObject stored=keys==null?null:keys.optJSONObject("ttsProviders");
        if(stored!=null){for(Iterator<String> it=stored.keys();it.hasNext();)ids.add(it.next());}
        for(String id:ids){
            JSONObject entry=ttsEntry(keys,id);
            JSONObject item=new JSONObject()
                .put("configured",ttsConfigured(keys,id))
                .put("keyConfigured",ttsKeyConfigured(keys,id))
                .put("headers",headers(entry.optJSONArray("headers")));
            if(!entry.optString("base").isEmpty())item.put("base",entry.optString("base"));
            out.put(id,item);
        }
        return out;
    }
    static Map<String,String> requestHeaders(JSONObject settings,JSONObject keys,boolean tts) throws Exception {
        Map<String,String> result=new TreeMap<>(String.CASE_INSENSITIVE_ORDER);result.put("Content-Type","application/json");
        if(tts){
            String provider=ttsProvider(settings);
            JSONObject entry=ttsEntry(keys,provider);
            String key=entry.optString("key");
            if(!key.isEmpty())result.put("Authorization","Bearer "+key);
            JSONArray rows=headers(entry.optJSONArray("headers"));
            for(int i=0;i<rows.length();i++){JSONObject row=rows.getJSONObject(i);result.put(row.getString("name"),row.getString("value"));}
            return result;
        }
        String llmId=llmProvider(settings);
        JSONObject entry=llmEntry(keys,llmId);
        String key=entry.optString("key");boolean anthropic="anthropic".equals(settings.optString("llmProtocol"));
        if(!key.isEmpty())result.put(anthropic?"x-api-key":"Authorization",anthropic?key:"Bearer "+key);
        if(anthropic)result.put("anthropic-version","2023-06-01");
        JSONArray rows=headers(entry.optJSONArray("headers"));
        for(int i=0;i<rows.length();i++){JSONObject row=rows.getJSONObject(i);result.put(row.getString("name"),row.getString("value"));}
        return result;
    }
    static boolean configured(JSONObject keys){return !keys.optString("llmKey").isEmpty()||keys.optJSONArray("llmHeaders")!=null&&keys.optJSONArray("llmHeaders").length()>0;}
    static String redact(String message,JSONObject keys){
        if(message==null||keys==null)return message;
        for(String name:new String[]{"llmKey","ttsKey"}){String value=keys.optString(name);if(!value.isEmpty())message=message.replace(value,"[已隐藏]");}
        message=redactHeaders(message,keys.optJSONArray("llmHeaders"));
        for(String mapKey:new String[]{"llmProviders","ttsProviders"}){
            JSONObject map=keys.optJSONObject(mapKey);
            if(map!=null){
                for(Iterator<String> it=map.keys();it.hasNext();){
                    JSONObject entry=map.optJSONObject(it.next());
                    if(entry==null)continue;
                    String key=entry.optString("key");if(!key.isEmpty())message=message.replace(key,"[已隐藏]");
                    message=redactHeaders(message,entry.optJSONArray("headers"));
                }
            }
        }
        return message;
    }
    private static String redactHeaders(String message,JSONArray rows){
        if(rows!=null)for(int i=0;i<rows.length();i++){JSONObject row=rows.optJSONObject(i);String value=row==null?"":row.optString("value");if(!value.isEmpty())message=message.replace(value,"[已隐藏]");}
        return message;
    }
    static JSONObject credentials(String provider,JSONObject settings,JSONObject change,JSONObject existing) throws Exception {
        return credentials(provider,settings,change,existing,true);
    }
    static JSONObject credentials(String provider,JSONObject settings,JSONObject change,JSONObject existing,boolean requireModel) throws Exception {
        if(!"llm".equals(provider)&&!"tts".equals(provider))throw new Exception("无效模型类型");
        JSONObject next=new JSONObject(existing.toString());next.remove("_modelSave");
        String operation=change.optString("operation","keep");
        if(!"replace".equals(operation)&&!"clear".equals(operation)&&!"keep".equals(operation))throw new Exception("无效密钥操作");
        if("llm".equals(provider)){
            String llmId=llmProvider(settings);
            if(!llmProviderValid(llmId))throw new Exception("无效提供商");
            String target=base(settings.optString("llmBase"));
            if(requireModel&&settings.optString("llmModel").trim().isEmpty())throw new Exception("请填写模型 ID");
            if(!protocol(settings.optString("llmProtocol")))throw new Exception("无效 API 格式");
            JSONObject providers=next.optJSONObject("llmProviders");
            if(providers==null){
                providers=new JSONObject();
                String legacyId=existing.optString("llmActiveProvider","other");
                if(configured(existing)&&!legacyId.equals(llmId)){
                    JSONObject legacyEntry=llmEntry(existing,legacyId);
                    if(legacyEntry.length()>0)providers.put(legacyId,legacyEntry);
                }
                next.put("llmProviders",providers);
            }
            JSONObject prevEntry=llmEntry(existing,llmId);
            JSONObject entry=new JSONObject(prevEntry.toString());
            if("replace".equals(operation)){
                String key=change.optString("key").trim();if(key.isEmpty())throw new Exception("请填写 API Key");entry.put("key",key);
            }else if("clear".equals(operation))entry.remove("key");
            if(change.has("headers"))entry.put("headers",headers(change.getJSONArray("headers")));
            boolean hasPrevConfig=llmConfigured(existing,llmId);
            boolean newHeaders=change.has("headers")&&entry.optJSONArray("headers")!=null&&entry.optJSONArray("headers").length()>0;
            boolean freshHeaders=newHeaders&&!hasPrevConfig;
            String prevBase=prevEntry.optString("base","");
            if(!"replace".equals(operation)&&!("clear".equals(operation)&&newHeaders)&&!freshHeaders&&!target.equals(prevBase))
                throw new Exception("服务地址已改变，请填写对应密钥");
            entry.put("base",target);
            providers.put(llmId,entry);
            JSONArray deleteProviders=change.optJSONArray("deleteProviders");
            if(deleteProviders!=null){
                for(int i=0;i<deleteProviders.length();i++){
                    String delId=deleteProviders.optString(i,"").trim();
                    if(llmProviderValid(delId)&&!delId.equals(llmId))providers.remove(delId);
                }
            }
            next.put("llmActiveProvider",llmId);
            next.put("llmBase",target);
            String activeKey=entry.optString("key");
            if(activeKey.isEmpty())next.remove("llmKey");else next.put("llmKey",activeKey);
            JSONArray activeHeaders=entry.optJSONArray("headers");
            if(activeHeaders==null||activeHeaders.length()==0)next.remove("llmHeaders");else next.put("llmHeaders",headers(activeHeaders));
            return next;
        }
        // Per-provider isolated TTS credentials
        String ttsId=ttsProvider(settings);
        if(!ttsProviderValid(ttsId))throw new Exception("无效语音服务提供商");
        String proto=settings.optString("ttsProtocol","").trim();
        if(proto.isEmpty())proto=ttsDefaultProtocol(ttsId);
        if(!ttsProtocol(proto))throw new Exception("无效语音服务 API 格式");
        String targetBase=ttsEffectiveBase(settings);
        JSONObject providers=next.optJSONObject("ttsProviders");
        if(providers==null){providers=new JSONObject();next.put("ttsProviders",providers);}
        JSONObject prevEntry=ttsEntry(existing,ttsId);
        JSONObject entry=new JSONObject(prevEntry.toString());
        if("replace".equals(operation)){
            String key=change.optString("key").trim();if(key.isEmpty())throw new Exception("请填写 API Key");entry.put("key",key);
        }else if("clear".equals(operation))entry.remove("key");
        if(change.has("headers"))entry.put("headers",headers(change.getJSONArray("headers")));
        boolean hasPrevConfig=ttsConfigured(existing,ttsId);
        boolean newHeaders=change.has("headers")&&entry.optJSONArray("headers")!=null&&entry.optJSONArray("headers").length()>0;
        boolean freshHeaders=newHeaders&&!hasPrevConfig;
        String prevBase=prevEntry.optString("base",ttsDefaultBase(ttsId));
        if(hasPrevConfig&&!"replace".equals(operation)&&!("clear".equals(operation)&&newHeaders)&&!freshHeaders&&!prevBase.isEmpty()&&!targetBase.equals(prevBase))
            throw new Exception("服务地址已改变，请填写对应密钥");
        entry.put("base",targetBase);
        providers.put(ttsId,entry);
        // Keep legacy top-level ttsKey mirrored with MiMo for backward compatibility.
        if("mimo".equals(ttsId)){
            String mimoKey=entry.optString("key");
            if(mimoKey.isEmpty())next.remove("ttsKey");else next.put("ttsKey",mimoKey);
        }
        return next;
    }
    static JSONObject apply(String provider,JSONObject previous,JSONObject patch) throws Exception {
        JSONObject next=new JSONObject(previous.toString());
        String[] allowed="llm".equals(provider)?FIELDS:"tts".equals(provider)?TTS_FIELDS:null;
        if(allowed==null)throw new Exception("无效模型类型");
        for(Iterator<String> it=patch.keys();it.hasNext();){String key=it.next();
            if(!Arrays.asList(allowed).contains(key))throw new Exception("无效模型配置字段");
            next.put(key,patch.get(key));
        }
        if("llm".equals(provider)){
            next.put("llmBase",base(next.optString("llmBase")));next.put("llmModel",next.optString("llmModel").trim());next.put("llmUserConfigured",true);
            String llmId=llmProvider(next);
            if(!llmProviderValid(llmId))throw new Exception("无效提供商");
            next.put("llmProvider",llmId);
            JSONArray models=next.optJSONArray("llmModels");if(models!=null){Set<String> ids=new LinkedHashSet<>();for(int i=0;i<models.length();i++){String id=models.getString(i).trim();if(!id.isEmpty())ids.add(id);}if(!next.optString("llmModel").isEmpty())ids.add(next.optString("llmModel"));next.put("llmModels",new JSONArray(ids));}
            JSONObject profiles=next.optJSONObject("llmProfiles");
            if(profiles!=null){
                JSONObject cleanProfiles=new JSONObject();
                for(Iterator<String> it=profiles.keys();it.hasNext();){
                    String pid=it.next();
                    if(llmProviderValid(pid)&&profiles.optJSONObject(pid)!=null)cleanProfiles.put(pid,profiles.optJSONObject(pid));
                }
                next.put("llmProfiles",cleanProfiles);
            }
        }else{
            String ttsId=ttsProvider(next);
            if(!ttsProviderValid(ttsId))throw new Exception("无效语音服务提供商");
            next.put("ttsProvider",ttsId);
            String proto=next.optString("ttsProtocol","").trim();
            if(proto.isEmpty())proto=ttsDefaultProtocol(ttsId);
            if(!ttsProtocol(proto))throw new Exception("无效语音服务 API 格式");
            next.put("ttsProtocol",proto);
            next.put("ttsBase",ttsEffectiveBase(next));
            String model=next.optString("ttsModel","").trim();
            if(model.isEmpty())model="minimax_t2a".equals(proto)?"speech-2.8-hd":"mimo-v2.5-tts";
            next.put("ttsModel",model);
            JSONArray models=next.optJSONArray("ttsModels");
            if(models!=null){Set<String> ids=new LinkedHashSet<>();for(int i=0;i<models.length();i++){String id=models.getString(i).trim();if(!id.isEmpty())ids.add(id);}ids.add(model);next.put("ttsModels",new JSONArray(ids));}
        }
        return next;
    }
    static boolean matches(JSONObject current,JSONObject patch){
        if(current==null)return false;
        for(Iterator<String> it=patch.keys();it.hasNext();){String key=it.next();if(!String.valueOf(current.opt(key)).equals(String.valueOf(patch.opt(key))))return false;}
        return true;
    }
}
