import { Meta } from './ui';

/** Independence and sourcing notice. Shown under every page tab and at the foot of the map sidebar. */
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <Meta>
        Polititype is an independent project, not affiliated with or endorsed by Pew Research Center, Gallup or anyone else cited here.
        Scores are editorial estimates for exploration, not statements of fact. Sources are listed on the Method tab.
      </Meta>
    </footer>
  );
}
