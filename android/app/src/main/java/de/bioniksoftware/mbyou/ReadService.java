package de.bioniksoftware.mbyou;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import androidx.core.app.NotificationCompat;

/** Hält das Vorlesen und die Hörbuch-Erstellung am Leben, auch bei ausgeschaltetem Bildschirm. */
public class ReadService extends Service {
    private static final String CH = "vorlesen";
    private PowerManager.WakeLock lock;

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent i, int flags, int id) {
        if (i != null && "pause".equals(i.getAction())) { MBVoicePlugin.control("pause"); return START_NOT_STICKY; }
        if (Build.VERSION.SDK_INT >= 26) getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel(CH, "Vorlesen", NotificationManager.IMPORTANCE_LOW));
        int f = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent open = PendingIntent.getActivity(this, 1, new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), f);
        PendingIntent pause = PendingIntent.getService(this, 2, new Intent(this, ReadService.class).setAction("pause"), f);
        String title = i == null ? "" : i.getStringExtra("title");
        Notification n = new NotificationCompat.Builder(this, CH).setSmallIcon(android.R.drawable.ic_media_play).setContentTitle("MB You").setContentText(title)
                .setContentIntent(open).setOngoing(true).addAction(android.R.drawable.ic_media_pause, "Pause", pause).build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK); else startForeground(7, n);
        if (lock == null) { lock = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mbyou:vorlesen"); lock.acquire(6 * 3600 * 1000L); }
        return START_NOT_STICKY;
    }

    @Override public void onDestroy() { if (lock != null && lock.isHeld()) lock.release(); lock = null; super.onDestroy(); }
}
