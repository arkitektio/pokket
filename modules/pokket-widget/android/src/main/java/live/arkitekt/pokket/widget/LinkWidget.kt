package live.arkitekt.pokket.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import org.json.JSONObject

/**
 * The link widget: one page of pokket as a button. What it opens is stored
 * per widget when it is placed (`PokketWidgetModule.pinLink`, through
 * `LinkPinned`); one placed from the launcher's own list has nothing
 * stored and says how to pick a page.
 */
class LinkWidget : AppWidgetProvider() {
  data class Link(val kind: String, val title: String, val detail: String, val url: String) {
    fun toJson(): String =
      JSONObject().put("kind", kind).put("title", title).put("detail", detail).put("url", url).toString()

    companion object {
      fun fromJson(json: String?): Link? =
        json?.let {
          runCatching {
            val o = JSONObject(it)
            Link(o.optString("kind"), o.optString("title"), o.optString("detail"), o.getString("url"))
          }.getOrNull()
        }

      fun fromIntent(intent: Intent): Link? {
        val url = intent.getStringExtra(EXTRA_URL) ?: return null
        return Link(
          intent.getStringExtra(EXTRA_KIND) ?: "",
          intent.getStringExtra(EXTRA_TITLE) ?: "",
          intent.getStringExtra(EXTRA_DETAIL) ?: "",
          url,
        )
      }
    }
  }

  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { render(context, manager, it) }
  }

  override fun onDeleted(context: Context, ids: IntArray) {
    val editor = prefs(context).edit()
    ids.forEach { editor.remove(key(it)) }
    editor.apply()
  }

  companion object {
    const val EXTRA_KIND = "pokket.widget.kind"
    const val EXTRA_TITLE = "pokket.widget.title"
    const val EXTRA_DETAIL = "pokket.widget.detail"
    const val EXTRA_URL = "pokket.widget.url"

    private const val PREFS = "pokket_widgets"

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun key(id: Int) = "link_$id"

    /** Keep what widget `id` opens, and draw it. */
    fun place(context: Context, id: Int, link: Link) {
      prefs(context).edit().putString(key(id), link.toJson()).apply()
      render(context, AppWidgetManager.getInstance(context), id)
    }

    fun render(context: Context, manager: AppWidgetManager, id: Int) {
      val link = Link.fromJson(prefs(context).getString(key(id), null))
      val views = RemoteViews(context.packageName, R.layout.pokket_link_widget)
      if (link != null) {
        views.setTextViewText(R.id.pokket_widget_kind, link.kind)
        views.setTextViewText(R.id.pokket_widget_title, link.title)
        views.setTextViewText(R.id.pokket_widget_detail, link.detail)
      } else {
        views.setTextViewText(R.id.pokket_widget_kind, "pokket")
        views.setTextViewText(R.id.pokket_widget_title, context.getString(R.string.pokket_link_widget_empty_title))
        views.setTextViewText(R.id.pokket_widget_detail, context.getString(R.string.pokket_link_widget_empty_detail))
      }
      // The link opens pokket itself, never another app that answers to the scheme.
      val open = Intent(Intent.ACTION_VIEW, Uri.parse(link?.url ?: "pokket:///"))
        .setPackage(context.packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      val pending = PendingIntent.getActivity(
        context,
        id,
        open,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
      views.setOnClickPendingIntent(R.id.pokket_widget_root, pending)
      views.setOnClickPendingIntent(R.id.pokket_widget_open, pending)
      manager.updateAppWidget(id, views)
    }
  }
}

/**
 * Told by the launcher that a widget asked for by `pinLink` was placed, with
 * its id. Apart from `LinkWidget`, which has to be open to other apps (the
 * launcher): this one is not, so none can change what a widget opens.
 */
class LinkPinned : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
    val link = LinkWidget.Link.fromIntent(intent) ?: return
    if (id != AppWidgetManager.INVALID_APPWIDGET_ID) LinkWidget.place(context, id, link)
  }
}
