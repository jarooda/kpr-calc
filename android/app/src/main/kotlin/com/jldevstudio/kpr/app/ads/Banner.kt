package com.jldevstudio.kpr.app.ads

import android.util.Log
import android.view.View
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.google.android.libraries.ads.mobile.sdk.banner.AdSize
import com.google.android.libraries.ads.mobile.sdk.banner.AdView
import com.google.android.libraries.ads.mobile.sdk.banner.BannerAd
import com.google.android.libraries.ads.mobile.sdk.banner.BannerAdRequest
import com.google.android.libraries.ads.mobile.sdk.common.AdLoadCallback
import com.google.android.libraries.ads.mobile.sdk.common.LoadAdError
import com.jldevstudio.kpr.app.BuildConfig

/**
 * The app's only ad. Its height is reserved before it loads so nothing moves under a finger,
 * and given back to the app when there is no connection or no ad.
 */
@Composable
fun Banner(visible: Boolean, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    var available by remember { mutableStateOf(Ads.isOnline(context)) }
    var loaded by remember { mutableStateOf(false) }
    // A second request would cancel the one in flight.
    var loading by remember { mutableStateOf(false) }
    var attempt by remember { mutableIntStateOf(0) }

    // Coming back to the app is the moment to try again after a failure.
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        if (!loaded && !loading && Ads.isOnline(context)) {
            available = true
            attempt++
        }
    }

    Box(modifier.fillMaxWidth()) {
        // The standard banner: adaptive ones grow up to 128 dp, which would hide the form on most phones.
        val size = AdSize.BANNER
        val shown = visible && available
        Column(Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.background)) {
            if (shown) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            // The gap keeps taps on the tab bar from landing on the ad.
            Box(
                if (shown) Modifier.fillMaxWidth().padding(vertical = 8.dp).height(size.height.dp) else Modifier.size(0.dp),
                contentAlignment = Alignment.Center,
            ) {
                if (Ads.ready) {
                    var view by remember { mutableStateOf<AdView?>(null) }
                    AndroidView(
                        factory = { AdView(it).also { created -> view = created } },
                        // Kept while the keyboard hides it, so typing does not cause new ad requests.
                        update = { it.visibility = if (shown) View.VISIBLE else View.GONE },
                        onRelease = { it.destroy() },
                    )
                    LaunchedEffect(view, size, attempt) {
                        val adView = view
                        if (adView == null || loaded || loading || !available) return@LaunchedEffect
                        loading = true
                        adView.loadAd(
                            BannerAdRequest.Builder(BuildConfig.BANNER_ID, size).build(),
                            object : AdLoadCallback<BannerAd> {
                                override fun onAdLoaded(ad: BannerAd) {
                                    loading = false
                                    loaded = true
                                }

                                override fun onAdFailedToLoad(adError: LoadAdError) {
                                    Log.i("Banner", "No ad: $adError")
                                    loading = false
                                    available = adError.code == LoadAdError.ErrorCode.CANCELLED
                                }
                            },
                        )
                    }
                }
            }
        }
    }
}
