package com.jldevstudio.kpr.app.ads

import android.app.Activity
import android.content.Context
import android.net.ConnectivityManager
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.google.android.libraries.ads.mobile.sdk.MobileAds
import com.google.android.libraries.ads.mobile.sdk.initialization.InitializationConfig
import com.google.android.ump.ConsentInformation
import com.google.android.ump.ConsentRequestParameters
import com.google.android.ump.UserMessagingPlatform
import com.jldevstudio.kpr.app.BuildConfig
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.concurrent.thread

/** Asks for ad consent where the law requires it, and only then starts the ad SDK. No loan numbers are passed on. */
object Ads {
    private val initialized = AtomicBoolean()

    /** True once consent allows ads and the SDK has started. */
    var ready by mutableStateOf(false)
        private set

    /** Where consent was asked, people must be able to change their answer later. */
    var privacyOptionsRequired by mutableStateOf(false)
        private set

    fun start(activity: Activity) {
        if (ready) return
        val consent = UserMessagingPlatform.getConsentInformation(activity)
        val proceed = {
            privacyOptionsRequired = consent.privacyOptionsRequirementStatus ==
                ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED
            if (consent.canRequestAds()) initialize(activity.applicationContext)
        }
        consent.requestConsentInfoUpdate(
            activity,
            ConsentRequestParameters.Builder().build(),
            { UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity) { proceed() } },
            // An answer from an earlier start still counts when this check fails.
            { proceed() },
        )
    }

    private fun initialize(context: Context) {
        if (!initialized.compareAndSet(false, true)) return
        // Reads from disk, so it stays off the main thread.
        thread(name = "ads-init") {
            MobileAds.initialize(context, InitializationConfig.Builder(BuildConfig.AD_APP_ID).build())
            ready = true
        }
    }

    fun showPrivacyOptions(activity: Activity) = UserMessagingPlatform.showPrivacyOptionsForm(activity) {}

    fun isOnline(context: Context): Boolean =
        context.getSystemService(ConnectivityManager::class.java)?.activeNetwork != null
}
