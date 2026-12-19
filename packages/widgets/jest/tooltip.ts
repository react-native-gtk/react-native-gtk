import type {ViewProps} from 'react-native';

// What GTK makes of a widget's tooltip for assistive technologies: the name
// of a widget that has no other, neither its label nor a title, and the
// description of one without a hint, unless the tooltip is its name.
export function tooltipAccessibility(
  {tooltip, accessibilityLabel, accessibilityHint}: ViewProps,
  title: string | null | undefined,
): Pick<ViewProps, 'accessibilityLabel' | 'accessibilityHint'> {
  const label = accessibilityLabel || (title ? undefined : tooltip);
  const name = label || title;
  return {
    accessibilityLabel: label,
    accessibilityHint: accessibilityHint || (tooltip !== name ? tooltip : undefined),
  };
}
