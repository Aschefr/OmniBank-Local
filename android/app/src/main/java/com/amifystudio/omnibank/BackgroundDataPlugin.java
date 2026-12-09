package com.amifystudio.omnibank;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.ConnectivityManager;
import android.net.Uri;
import android.provider.Settings;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Les notifications système passent par une relève en arrière-plan. Si Android refuse les données
 * mobiles en arrière-plan à l'appli (réglage « Données en arrière-plan » coupé, ou économiseur de
 * données), la relève attend le Wi-Fi : la carte des notifications le signale et ouvre le réglage.
 */
@CapacitorPlugin(name = "BackgroundData")
public class BackgroundDataPlugin extends Plugin {

    @PluginMethod
    public void getStatus(PluginCall call) {
        ConnectivityManager cm = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
        JSObject ret = new JSObject();
        ret.put("restricted", cm != null
            && cm.getRestrictBackgroundStatus() == ConnectivityManager.RESTRICT_BACKGROUND_STATUS_ENABLED);
        call.resolve(ret);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Uri pkg = Uri.parse("package:" + getContext().getPackageName());
        Intent intent = new Intent(Settings.ACTION_IGNORE_BACKGROUND_DATA_RESTRICTIONS_SETTINGS, pkg);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(intent);
        } catch (ActivityNotFoundException e) {
            Intent details = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg);
            details.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(details);
        }
        call.resolve();
    }
}
