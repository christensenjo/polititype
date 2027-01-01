import { useEffect, useState } from 'react';
import type { ExploreSession } from './useExplore';
import { cleanName, downloadShareImage, encodeShare, MAX_NAME_CHARS, sharedTitle, sharePath } from '../lib/share';
import { Button, HelpDialog, Meta, TextArea } from './ui';

/** The Share button and its dialog: an optional name, the link as it will be sent, and ways to send it. Nothing until an axis is scored. */
export function ShareResult({ session, label = 'Share' }: { session: ExploreSession; label?: string }) {
  const code = encodeShare(session.stances);
  if (!code) return null;
  return (
    <HelpDialog trigger={label} icon="share" compact title="Share your result">
      <ShareForm code={code} name={session.shareName} setName={session.setShareName} />
    </HelpDialog>
  );
}

function ShareForm({ code, name, setName }: { code: string; name: string; setName: (name: string) => void }) {
  const [copied, setCopied] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const shown = cleanName(name) || null;
  const url = window.location.origin + sharePath(code, shown);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    setProblem(null);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(url);
    } catch {
      setProblem('Your browser did not allow copying. Select the link above and copy it.');
    }
  };
  const send = async () => {
    setProblem(null);
    try {
      await navigator.share({ title: `${sharedTitle(shown)} · Polititype`, url });
    } catch (e) {
      // Closing the share sheet is not a failure.
      if (!(e instanceof DOMException && e.name === 'AbortError')) setProblem('Your browser could not share the link. Copy it instead.');
    }
  };

  return (
    <div className="share-form">
      <div>
        <Meta>Display name (optional)</Meta>
        <TextArea label="Display name (optional)" value={name} onChange={setName} onSubmit={copy} rows={1} maxLength={MAX_NAME_CHARS} />
      </div>
      <div>
        <Meta>Link</Meta>
        <p className="share-link">{url}</p>
      </div>
      <Meta>
        The link holds only your stance scores, rounded to whole numbers, and the name if you add one. It never includes your
        conversation or API key. Core priorities are left out, so the shared placement can differ slightly from yours.
      </Meta>
      <div className="row">
        <Button variant="primary" icon={copied === url ? 'check' : undefined} onClick={copy}>{copied === url ? 'Link copied' : 'Copy link'}</Button>
        {typeof navigator.share === 'function' && <Button icon="share" onClick={send}>Share via…</Button>}
        <Button icon="download" onClick={() => downloadShareImage(code, shown)}>Download image</Button>
      </div>
      <span className="visually-hidden" role="status">{copied === url ? 'Link copied' : ''}</span>
      {problem && <p className="explore-error" role="alert">{problem}</p>}
    </div>
  );
}
