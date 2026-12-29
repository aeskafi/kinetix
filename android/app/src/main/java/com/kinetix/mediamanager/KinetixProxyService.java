package com.kinetix.mediamanager;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

import androidx.core.app.NotificationCompat;

/**
 * Lightweight Foreground Service that keeps Kinetix's 127.0.0.1 HLS loopback proxy
 * alive and unthrottled on Android 12-15 while an external player (VLC / mpv) is in
 * the foreground.
 */
public class KinetixProxyService extends Service {
    public static final String ACTION_START = "com.kinetix.mediamanager.PROXY_START";
    public static final String ACTION_STOP = "com.kinetix.mediamanager.PROXY_STOP";
    private static final String CHANNEL_ID = "kinetix_stream_proxy";
    private static final int NOTIFICATION_ID = 4201;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }

        ensureChannel();
        Intent stopIntent = new Intent(this, KinetixProxyService.class);
        stopIntent.setAction(ACTION_STOP);
        int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent stopPending = PendingIntent.getService(this, 0, stopIntent, piFlags);

        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle("Kinetix Stream Proxy")
                .setContentText("Keeping HLS stream active for VLC / mpv")
                .setOngoing(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Stop", stopPending)
                .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
            );
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }

        return START_NOT_STICKY;
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null && nm.getNotificationChannel(CHANNEL_ID) == null) {
                NotificationChannel ch = new NotificationChannel(
                        CHANNEL_ID,
                        "Stream Proxy",
                        NotificationManager.IMPORTANCE_LOW
                );
                ch.setDescription("Keeps local HLS proxy active while playing in VLC or mpv");
                nm.createNotificationChannel(ch);
            }
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
