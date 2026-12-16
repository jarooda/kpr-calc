package com.jldevstudio.kpr.app

import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.withFrameNanos
import androidx.lifecycle.viewmodel.compose.viewModel
import com.jldevstudio.kpr.app.ads.Ads
import com.jldevstudio.kpr.app.ui.KprTheme
import com.jldevstudio.kpr.app.ui.MainScreen

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // The area behind the status bar is dark green in both themes, so its icons stay light.
        enableEdgeToEdge(statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT))
        setContent {
            KprTheme { MainScreen(viewModel()) }
            LaunchedEffect(Unit) {
                // The calculator shows first; consent and ads follow.
                withFrameNanos {}
                Ads.start(this@MainActivity)
            }
        }
    }
}
