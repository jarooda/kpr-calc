package com.jldevstudio.kpr.app.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.unit.dp

/** Drawn for this app instead of bundling an icon library. Square ends match the jenjang bar. */
object KprIcons {
    private fun icon(name: String, stroke: String? = null, fill: String? = null) =
        ImageVector.Builder(name, 24.dp, 24.dp, 24f, 24f).apply {
            fill?.let { addPath(addPathNodes(it), fill = SolidColor(Color.Black)) }
            stroke?.let {
                addPath(
                    addPathNodes(it),
                    stroke = SolidColor(Color.Black),
                    strokeLineWidth = 2f,
                    strokeLineCap = StrokeCap.Butt,
                    strokeLineJoin = StrokeJoin.Miter,
                )
            }
        }.build()

    /** Installments that step up over the rate periods. */
    val Hitung = icon("Hitung", fill = "M3,14h5v6h-5z M9.5,9h5v11h-5z M16,4h5v16h-5z")

    /** A balance that drops to zero. */
    val Pelunasan = icon("Pelunasan", stroke = "M4,3v17h17 M7,6h4v5h4v5h5")

    val Tabel = icon("Tabel", stroke = "M3,5h18v14h-18z M3,10h18 M9,10v9")

    val Up = icon("Up", stroke = "M6,14.5l6,-6l6,6")
    val Down = icon("Down", stroke = "M6,9.5l6,6l6,-6")
    val Left = icon("Left", stroke = "M14.5,6l-6,6l6,6")
    val Right = icon("Right", stroke = "M9.5,6l6,6l-6,6")
    val Close = icon("Close", stroke = "M6,6l12,12 M18,6l-12,12")
    val Info = icon("Info", stroke = "M12,3a9,9 0 1 1 0,18a9,9 0 1 1 0,-18z M12,11v6", fill = "M11,7h2v2h-2z")
}
