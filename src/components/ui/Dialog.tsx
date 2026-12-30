import type { ReactNode } from 'react';
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@ui-sdk/react/dialog';
import { Icon } from './Icon';

/**
 * A line of plain text that opens an explainer in a modal dialog over a backdrop. Closed by default.
 * The trigger is a real button that looks like text: no box, border or icon, a dashed underline on hover and focus.
 * Built on @ui-sdk/react/dialog: DialogTrigger (the text button, aria-haspopup="dialog"), DialogBackdrop,
 * DialogContent (role dialog, aria-modal, focus trapped inside, named by DialogTitle and described by
 * DialogDescription) and DialogClose (the close button). Escape, the close button or a press on the backdrop closes it, and focus
 * returns to the trigger.
 */
export function HelpDialog({ trigger, title, description, children }: { trigger: ReactNode; title: ReactNode; description?: ReactNode; children?: ReactNode }) {
  return (
    <Dialog>
      <DialogTrigger className="ds-text-trigger">{trigger}</DialogTrigger>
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
