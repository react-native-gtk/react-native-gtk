import ViewStackPageNativeComponent, {type NativeProps} from './ViewStackPageNativeComponent';

/** {@link ViewStackPage}'s props. */
export type ViewStackPageProps = Omit<NativeProps, 'iconName'> & {
  /**
   * An icon of `@react-native-gtk/icons` switchers show for the page, such
   * as `icon={MailUnreadIcon}`.
   */
  icon?: {iconName: string; addToTheme: () => void};
  /** Or the name of an icon in the icon theme. */
  iconName?: string;
};

/**
 * A page of a {@link ViewStack}, which switchers show by its title, icon and
 * badge. It takes the size GTK gives it.
 *
 * @example
 * ```tsx
 * <ViewStackPage name="inbox" title="Inbox" icon={MailUnreadIcon} badgeNumber={3}>
 *   <Inbox />
 * </ViewStackPage>
 * ```
 */
export default function ViewStackPage({icon, iconName, ...props}: ViewStackPageProps) {
  icon?.addToTheme();
  return <ViewStackPageNativeComponent {...props} iconName={icon?.iconName ?? iconName} />;
}
