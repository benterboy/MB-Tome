package de.bioniksoftware.mbyou;

import android.content.Context;
import android.util.AttributeSet;
import android.view.View;

import com.getcapacitor.CapacitorWebView;

/** Anzeige der App. Android friert eine unsichtbare Seite nach etwa fünf Minuten ein; solange eine Aufgabe läuft, bleibt sie deshalb wach. */
public class MBWebView extends CapacitorWebView {
    private boolean keep = false; private int real = View.VISIBLE;

    public MBWebView(Context c, AttributeSet a) { super(c, a); }

    @Override
    protected void onWindowVisibilityChanged(int v) { real = v; if (keep && v != View.VISIBLE) return; super.onWindowVisibilityChanged(v); }

    /** Nur im Oberflächen-Thread aufrufen. */
    public void setKeep(boolean on) { if (keep == on) return; keep = on; if (real != View.VISIBLE) super.onWindowVisibilityChanged(on ? View.VISIBLE : real); }
}
