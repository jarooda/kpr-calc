package com.jldevstudio.kpr.app.ui

import androidx.activity.compose.BackHandler
import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.displayCutout
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.jldevstudio.kpr.app.KprViewModel
import com.jldevstudio.kpr.app.ads.Ads
import com.jldevstudio.kpr.app.ads.Banner
import com.jldevstudio.kpr.state.exampleState
import kotlinx.coroutines.launch

enum class Tab(val label: String, val title: String, val icon: ImageVector) {
    HITUNG("Hitung", "Hitung", KprIcons.Hitung),
    PELUNASAN("Pelunasan", "Pelunasan dan take over", KprIcons.Pelunasan),
    TABEL("Tabel", "Tabel angsuran", KprIcons.Tabel),
}

/** Phones on their side: a tab bar, a fixed header and a keyboard would leave no room for the form. */
private val SHORT_WINDOW = 480.dp

private val READING_WIDTH = 720.dp

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun MainScreen(vm: KprViewModel) {
    var tab by rememberSaveable { mutableStateOf(Tab.HITUNG) }
    val typing = WindowInsets.isImeVisible
    BackHandler(enabled = tab != Tab.HITUNG) { tab = Tab.HITUNG }

    val sides = WindowInsets.navigationBars.union(WindowInsets.displayCutout).only(WindowInsetsSides.Horizontal)
    BoxWithConstraints(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        // The whole window, so opening the keyboard does not switch layouts.
        val short = maxHeight < SHORT_WINDOW
        val wide = maxWidth >= TWO_COLUMNS
        Row(Modifier.fillMaxSize()) {
            if (short) TabRail(tab) { tab = it }
            Column(
                Modifier
                    .weight(1f)
                    .fillMaxHeight()
                    .windowInsetsPadding(if (short) sides.only(WindowInsetsSides.End) else sides)
                    .windowInsetsPadding(WindowInsets.ime.union(if (short) WindowInsets.navigationBars else WindowInsets(0)).only(WindowInsetsSides.Bottom)),
            ) {
                TabContent(vm, tab, short, wide, Modifier.weight(1f)) { tab = it }
                // Hidden while typing: the form needs the room, and taps near the keyboard could hit the ad.
                Banner(visible = !typing)
                if (!short && !typing) TabBar(tab) { tab = it }
            }
        }
    }
}

@Composable
private fun TabBar(selected: Tab, onSelect: (Tab) -> Unit) {
    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
    NavigationBar(containerColor = MaterialTheme.colorScheme.surface) {
        Tab.entries.forEach { tab ->
            NavigationBarItem(
                selected = tab == selected,
                onClick = { onSelect(tab) },
                icon = { Icon(tab.icon, contentDescription = null) },
                label = { Text(tab.label) },
            )
        }
    }
}

@Composable
private fun TabRail(selected: Tab, onSelect: (Tab) -> Unit) {
    NavigationRail(containerColor = MaterialTheme.colorScheme.surface) {
        Tab.entries.forEach { tab ->
            NavigationRailItem(
                selected = tab == selected,
                onClick = { onSelect(tab) },
                icon = { Icon(tab.icon, contentDescription = null) },
                label = { Text(tab.label) },
            )
        }
    }
}

@Composable
private fun TabContent(vm: KprViewModel, tab: Tab, short: Boolean, wide: Boolean, modifier: Modifier, onTab: (Tab) -> Unit) {
    val snackbar = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    val hitungScroll = rememberScrollState()
    val pelunasanScroll = rememberScrollState()
    val tabelList = rememberLazyListState()

    fun reset() {
        val before = vm.state
        vm.update { exampleState() }
        scope.launch {
            val answer = snackbar.showSnackbar("Isian kembali ke contoh awal", "Urungkan", duration = SnackbarDuration.Long)
            if (answer == SnackbarResult.ActionPerformed) vm.update { before }
        }
    }

    Box(modifier.fillMaxWidth()) {
        Column(Modifier.fillMaxSize()) {
            when (tab) {
                Tab.HITUNG -> HitungTab(vm, hitungScroll, headerScrolls = short, wide = wide, onReset = ::reset)
                Tab.PELUNASAN -> {
                    TitleBar(tab)
                    if (vm.results.schedule == null) {
                        FixFormFirst(vm.results.errors) { onTab(Tab.HITUNG) }
                    } else {
                        ScrollingColumn(pelunasanScroll) {
                            ScenarioSection(vm.state, vm.results, vm::update)
                            ComparisonSection(vm.results)
                            Disclaimer()
                        }
                    }
                }
                Tab.TABEL -> {
                    TitleBar(tab)
                    if (vm.results.schedule == null) {
                        FixFormFirst(vm.results.errors) { onTab(Tab.HITUNG) }
                    } else {
                        TabelScreen(
                            vm.state, vm.results, tabelList, vm::update,
                            Modifier.widthIn(max = READING_WIDTH).align(Alignment.CenterHorizontally),
                        )
                    }
                }
            }
        }
        SnackbarHost(snackbar, Modifier.align(Alignment.BottomCenter))
    }
}

@Composable
private fun HitungTab(vm: KprViewModel, scroll: ScrollState, headerScrolls: Boolean, wide: Boolean, onReset: () -> Unit) {
    val header = @Composable {
        Box(Modifier.fillMaxWidth().background(kprColors.header).windowInsetsPadding(WindowInsets.statusBars), Alignment.TopCenter) {
            ResultHeader(vm.results, onReset, Modifier.widthIn(max = if (wide) READING_WIDTH * 2 else READING_WIDTH))
        }
    }
    if (!headerScrolls) header()
    ScrollingColumn(scroll, if (wide) READING_WIDTH * 2 else READING_WIDTH, top = if (headerScrolls) header else null) {
        if (wide) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Column(Modifier.weight(1f), Arrangement.spacedBy(8.dp)) {
                    LoanSection(vm.state, vm::update)
                    ResultSection(vm.results)
                }
                Box(Modifier.weight(1f)) { SchemeSection(vm.state, vm::update) }
            }
        } else {
            LoanSection(vm.state, vm::update)
            SchemeSection(vm.state, vm::update)
            ResultSection(vm.results)
        }
        Disclaimer()
        val activity = LocalActivity.current
        if (Ads.privacyOptionsRequired && activity != null) {
            TextButton({ Ads.showPrivacyOptions(activity) }, Modifier.padding(start = 4.dp, bottom = 16.dp)) {
                Text("Pilihan privasi iklan")
            }
        }
    }
}

@Composable
private fun ScrollingColumn(
    scroll: ScrollState,
    maxWidth: Dp = READING_WIDTH,
    top: (@Composable () -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(Modifier.fillMaxSize().verticalScroll(scroll), horizontalAlignment = Alignment.CenterHorizontally) {
        top?.invoke()
        Column(Modifier.widthIn(max = maxWidth).padding(top = 8.dp), Arrangement.spacedBy(8.dp), content = content)
    }
}

@Composable
private fun TitleBar(tab: Tab) {
    Box(Modifier.fillMaxWidth().background(kprColors.header).windowInsetsPadding(WindowInsets.statusBars)) {
        Text(
            tab.title,
            Modifier.padding(horizontal = 16.dp, vertical = 14.dp).semantics { heading() },
            style = MaterialTheme.typography.titleLarge,
            color = kprColors.headerText,
        )
    }
}

@Composable
private fun FixFormFirst(errors: List<String>, onOpen: () -> Unit) {
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(16.dp), Arrangement.spacedBy(16.dp)) {
        ErrorList(errors)
        Button(onOpen, shape = MaterialTheme.shapes.small) { Text("Perbaiki di Hitung") }
    }
}
