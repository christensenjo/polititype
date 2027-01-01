import type { ReactNode } from 'react';
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@ui-sdk/react/dialog';
import { Icon, type IconName } from './Icon';

/**
 * A line of plain text that opens an explainer in a modal dialog over a backdrop. Closed by default.
 * The trigger is a real button that looks like text: no box, border or icon, a dashed underline on hover and focus.
 * Built on @ui-sdk/react/dialog: DialogTrigger (the text button, aria-haspopup="dialog"), DialogBackdrop,
 * DialogContent (role dialog, aria-modal, focus trapped inside, named by DialogTitle and described by
 * DialogDescription) and DialogClose (the close button). Escape, the close button or a press on the backdrop closes it, and focus
 * returns to the trigger.
 *
 * With `icon` the trigger is a small button with that icon instead, for a short task such as sharing. `compact`
 * narrows the panel to suit one.
 */
export function HelpDialog({ trigger, icon, compact, title, description, children }: {
  trigger: ReactNode; icon?: IconName; compact?: boolean; title: ReactNode; description?: ReactNode; children?: ReactNode;
}) {
  return (
    <Dialog>
      <DialogTrigger className={icon ? 'ds-btn ds-btn--default ds-btn--sm' : 'ds-text-trigger'}>{icon && <Icon name={icon} size="sm" />}{trigger}</DialogTrigger>
      <DialogBackdrop className="ds-dialog-backdrop" />
      <DialogContent className={compact ? 'ds-dialog ds-dialog--compact' : 'ds-dialog'} initialFocus="content">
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
