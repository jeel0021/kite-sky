package com.multicodegenius.kitesky;

import android.view.WindowManager;
import android.widget.ImageView;
import androidx.browser.trusted.TrustedWebActivityDisplayMode;
import com.google.androidbrowserhelper.trusted.LauncherActivity;

/** Opens the game edge to edge, also beside the camera. The page keeps its buttons clear of it. */
public class Launcher extends LauncherActivity {
    @Override protected TrustedWebActivityDisplayMode getDisplayMode() {
        return new TrustedWebActivityDisplayMode.ImmersiveMode(true, WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES);
    }

    /** The splash picture fills any screen; its title and kite are in the middle, where nothing is cropped. */
    @Override protected ImageView.ScaleType getSplashImageScaleType() { return ImageView.ScaleType.CENTER_CROP; }
}
