package live.arkitekt.pokket.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

/** What a link widget shows and opens. */
class LinkRecord : Record {
  @Field var kind: String = ""
  @Field var title: String = ""
  @Field var detail: String = ""
  @Field var url: String = ""
}

/** Places link widgets from JS (modules/pokket-widget/index.ts). */
class PokketWidgetModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("PokketWidget")

    Function("canPin") {
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
        AppWidgetManager.getInstance(context).isRequestPinAppWidgetSupported
    }

    Function("pinLink") { link: LinkRecord ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return@Function false
      val manager = AppWidgetManager.getInstance(context)
      if (!manager.isRequestPinAppWidgetSupported) return@Function false
      val provider = ComponentName(context, LinkWidget::class.java)
      // Handed back to the widget once the person accepts, with the new
      // widget's id added: mutable for that, and addressed to the widget alone.
      val callback = Intent(context, LinkWidget::class.java)
        .setAction(LinkWidget.ACTION_PINNED)
        .putExtra(LinkWidget.EXTRA_KIND, link.kind)
        .putExtra(LinkWidget.EXTRA_TITLE, link.title)
        .putExtra(LinkWidget.EXTRA_DETAIL, link.detail)
        .putExtra(LinkWidget.EXTRA_URL, link.url)
      val flags = PendingIntent.FLAG_UPDATE_CURRENT or
        (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0)
      // One request code per link, so two pinned in a row keep their own pages.
      val pending = PendingIntent.getBroadcast(context, link.url.hashCode(), callback, flags)
      manager.requestPinAppWidget(provider, null, pending)
    }
  }
}
