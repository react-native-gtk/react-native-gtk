// The props that show a TextInput in the entry the host registered as
// `componentName` with addEntry (<rngtk/Entry.h>), rather than in its bare
// editor: one of GTK's, or a package's, such as libadwaita's entry rows. Only
// TextInput's GTK variant reads them.
export function entryComponent(componentName: string): object {
  return {gtkEntryComponentName: componentName};
}
