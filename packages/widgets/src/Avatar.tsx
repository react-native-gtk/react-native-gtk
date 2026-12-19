import {Image, type ImageSourcePropType} from 'react-native';

import AvatarNativeComponent, {type NativeProps} from './AvatarNativeComponent';

/** {@link Avatar}'s props. */
export type AvatarProps = Omit<NativeProps, 'iconName' | 'image'> & {
  /**
   * An icon of `@react-native-gtk/icons`, such as `icon={PersonIcon}`, which
   * it shows without initials or a picture.
   */
  icon?: {iconName: string; addToTheme: () => void};
  /** Or the name of an icon in the icon theme. */
  iconName?: string;
  /**
   * A picture, as `Image`'s `source` takes it: a URL, a file or a
   * `require`d asset. Until it has loaded, or if it fails to, the avatar
   * shows its initials or its icon.
   */
  image?: ImageSourcePropType;
};

/**
 * A person's or a group's picture, in a circle, libadwaita's `AdwAvatar`.
 * Without a picture, it shows the initials of `text` with `showInitials`, or
 * an icon, on a color libadwaita picks from `text`.
 *
 * @example
 * ```tsx
 * <Avatar size={64} text="Mira Sol" showInitials />
 * <Avatar size={64} text="Mira Sol" image={{uri: photoUrl}} />
 * ```
 */
export default function Avatar({icon, iconName, image, ...props}: AvatarProps) {
  icon?.addToTheme();
  const source = image != null ? Image.resolveAssetSource(image) : undefined;
  return (
    <AvatarNativeComponent
      {...props}
      iconName={icon?.iconName ?? iconName}
      image={source ?? undefined}
    />
  );
}
