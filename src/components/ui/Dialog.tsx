import type { ReactNode } from 'react';
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@ui-sdk/react/dialog';
import { Icon } from './Icon';

/**
 * A small "?" button that opens an explainer in a modal dialog over a backdrop. Closed by default.
 * Built on @ui-sdk/react/dialog: DialogTrigger (the "?", aria-haspopup="dialog"), DialogBackdrop,
 * DialogContent (role dialog, aria-modal, focus trapped inside, named by DialogTitle and described by
 * DialogDescription) and DialogClose (the close button). Escape, the close button or a press on the backdrop closes it, and focus
 * returns to the "?".
 */
export function HelpDialog({ label, title, description, children }: { label: string; title: ReactNode; description?: ReactNode; children?: ReactNode }) {
  return (
    <Dialog>
      <DialogTrigger className="ds-btn ds-btn--default ds-btn--sm ds-btn--icon ds-help-trigger" aria-label={label}>?</DialogTrigger>
      <DialogBackdrop className="ds-dialog-backdrop" />
      <DialogContent className="ds-dialog" initialFocus="content">
        <header className="ds-dialog-head">
          <DialogTitle className="ds-dialog-title">{title}</DialogTitle>
          <DialogClose className="ds-btn ds-btn--ghost ds-btn--sm ds-btn--icon" aria-label="Close"><Icon name="close" size="sm" /></DialogClose>
        </header>
        {description && <DialogDescription className="ds-dialog-desc">{description}</DialogDescription>}
        <div className="ds-dialog-body">{children}</div>
      </DialogContent>
    </Dialog>
  );
}
