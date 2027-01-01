import { ABOUT } from '../lib/about';
import { HelpDialog, Meta, Text } from './ui';

/** Independence and sourcing notice. Shown at the foot of every page, and of the sidebar on the map. */
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <Meta>
        Polititype is an independent project, not affiliated with or endorsed by Pew Research Center, Gallup or anyone else cited here.
        Scores are editorial estimates for exploration, not statements of fact. Sources are listed on the Method page.
      </Meta>
      <div className="site-footer-about">
        <HelpDialog trigger={ABOUT.trigger} title={ABOUT.title} compact>
          <div className="about-content">
            {ABOUT.paragraphs.map((paragraph) => <Text key={paragraph}>{paragraph}</Text>)}
          </div>
          <div className="about-links">
            {ABOUT.links.map((link) => <a key={link.href} href={link.href}>{link.label}</a>)}
          </div>
        </HelpDialog>
      </div>
    </footer>
  );
}
