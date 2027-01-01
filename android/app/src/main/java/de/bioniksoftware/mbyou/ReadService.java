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

    static volatile ReadService live;

    private Notification build(String title, String head, boolean job, int progress) {
        int f = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent open = PendingIntent.getActivity(this, 1, new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), f);
        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CH).setContentIntent(open).setOngoing(true).setOnlyAlertOnce(true).setContentText(title);
        if (job) {
            b.setSmallIcon(android.R.drawable.stat_notify_sync).setContentTitle(head == null || head.isEmpty() ? "MB You" : head + (progress > 0 ? " · " + progress + " %" : "")).setProgress(100, Math.max(0, progress), progress <= 0)
                    .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Abbrechen", PendingIntent.getService(this, 4, new Intent(this, ReadService.class).setAction("cancel"), f));
        } else b.setSmallIcon(android.R.drawable.ic_media_play).setContentTitle("MB You").addAction(android.R.drawable.ic_media_pause, "Pause", PendingIntent.getService(this, 2, new Intent(this, ReadService.class).setAction("pause"), f));
        return b.build();
    }
    void show(String title, String head, boolean job, int progress) { try { ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(7, build(title, head, job, progress)); } catch (Exception ignored) {} }

    @Override
    public int onStartCommand(Intent i, int flags, int id) {
        if (i != null && i.getAction() != null) { MBVoicePlugin.control(i.getAction()); return START_NOT_STICKY; }
        if (Build.VERSION.SDK_INT >= 26) getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel(CH, "Vorlesen und Aufgaben", NotificationManager.IMPORTANCE_LOW));
        Notification n = i == null ? build("", "", false, -1) : build(i.getStringExtra("title"), i.getStringExtra("head"), i.getBooleanExtra("job", false), i.getIntExtra("progress", -1));
        if (Build.VERSION.SDK_INT >= 29) startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK); else startForeground(7, n);
        live = this;
        if (lock == null) { lock = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mbyou:arbeit"); lock.acquire(10 * 3600 * 1000L); }
        return START_NOT_STICKY;
    }

    @Override public void onDestroy() { live = null; if (lock != null && lock.isHeld()) lock.release(); lock = null; super.onDestroy(); }
}
