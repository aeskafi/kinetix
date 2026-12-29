package com.kinetix.mediamanager;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(KinetixMediaPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
