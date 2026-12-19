// The props that show a TextInput in the entry a package registered as
// `componentName` with addEntry (<rngtk/Entry.h>), rather than in its bare
// editor, such as GTK's own or libadwaita's entry rows. Only TextInput's GTK
// variant reads them.
export function entryComponent(componentName: string): object {
  return {gtkEntryComponentName: componentName};
}
