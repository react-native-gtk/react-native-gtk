#pragma once

#include <rngtk/View.h>

G_BEGIN_DECLS

// The widget of a Text's view: what GTK asks of a widget's type, as text for
// assistive technologies and key bindings, passed on to its component view,
// which does the work.
#define RNGTK_TYPE_PARAGRAPH_VIEW (rngtk_paragraph_view_get_type())
G_DECLARE_FINAL_TYPE(
    RngtkParagraphView,
    rngtk_paragraph_view,
    RNGTK,
    PARAGRAPH_VIEW,
    RngtkView)

G_END_DECLS
