import { Meta } from './ui';

/** Independence and sourcing notice. Shown at the foot of every page, and of the sidebar on the map. */
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <Meta>
        Polititype is an independent project, not affiliated with or endorsed by Pew Research Center, Gallup or anyone else cited here.
        Scores are editorial estimates for exploration, not statements of fact. Sources are listed on the Method page.
      </Meta>
    </footer>
  );
}
