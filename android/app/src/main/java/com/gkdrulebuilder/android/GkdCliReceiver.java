package com.gkdrulebuilder.android;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/** 本地命令行入口：adb/Shizuku 广播触发 WebView JS 执行和页面文本导出。 */
public class GkdCliReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String cmd = intent.getStringExtra("cmd");
        if (cmd == null) cmd = "status";
        MainActivity activity = MainActivity.getCliInstance();
        if (activity == null) {
            Log.i("GkdCli", "ERROR: MainActivity is not running");
            return;
        }
        String requestId = intent.getStringExtra("id");
        if (requestId == null) requestId = String.valueOf(System.currentTimeMillis());
        String js;
        if ("eval".equals(cmd)) {
            js = intent.getStringExtra("js");
            if (js == null) js = "document.body.innerText";
        } else if ("dom".equals(cmd)) {
            js = "document.body.innerText";
        } else if ("click".equals(cmd)) {
            String text = intent.getStringExtra("text");
            if (text == null) text = "";
            String q = org.json.JSONObject.quote(text);
            js = "(function(){var t=" + q + ";var els=Array.prototype.slice.call(document.querySelectorAll('button,[role=button],a,input,select'));"
                + "for(var i=0;i<els.length;i++){var e=els[i];var s=(e.innerText||e.textContent||e.getAttribute('aria-label')||e.value||'');"
                + "if(s.indexOf(t)>=0){e.click();return 'clicked:'+s.trim();}}return 'notfound:'+t;})()";
        } else {
            js = "JSON.stringify({title:document.title,url:location.href,text:(document.body?document.body.innerText:'').slice(0,3000)})";
        }
        activity.evaluateCliJavascript(js, requestId);
    }
}
