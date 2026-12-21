import { requireOptionalNativeModule, type NativeModule } from "expo";

/**
 * The home-screen widget's native half (modules/pokket-widget): an Android
 * widget that is one button opening one page of pokket, with a line on what
 * that page is. Absent on iOS for now; callers treat a missing module as
 * "no widgets here" (`lib/widgets/homeLink.ts`).
 */
declare class PokketWidgetModule extends NativeModule {
  /** Whether the launcher lets the app place a widget itself (Android 8 and up, most launchers). */
  canPin(): boolean;
  /**
   * Ask the launcher to place a link widget. The launcher shows its own
   * confirmation; the widget is set up once the person accepts. False when
   * the launcher refused to ask.
   */
  pinLink(link: { kind: string; title: string; detail: string; url: string }): boolean;
}

export const widgetNative = requireOptionalNativeModule<PokketWidgetModule>("PokketWidget");
