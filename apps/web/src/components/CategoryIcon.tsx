import {
  CircleHelp,
  Construction,
  Droplets,
  Lightbulb,
  MapPin,
  Trees,
  TriangleAlert,
  Trash2,
  Waves,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  construction: Construction,
  droplets: Droplets,
  'trash-2': Trash2,
  trash: Trash2,
  lightbulb: Lightbulb,
  waves: Waves,
  trees: Trees,
  tree: Trees,
  'triangle-alert': TriangleAlert,
  'alert-triangle': TriangleAlert,
  'circle-help': CircleHelp,
  'help-circle': CircleHelp,
  wrench: Wrench,
  'road-damage': Construction,
  'water-leakage': Droplets,
  garbage: Trash2,
  streetlight: Lightbulb,
  drainage: Waves,
  'park-maintenance': Trees,
  'public-safety': TriangleAlert,
  other: CircleHelp,
};

/**
 * Category icons are stored as Lucide names in the database (e.g. "droplets").
 * Older or custom records may still contain an emoji, which is rendered as-is.
 */
export function CategoryIcon({
  name,
  className = 'h-5 w-5',
}: {
  name?: string | null;
  className?: string;
}) {
  const value = (name || '').trim();
  const Icon = ICONS[value.toLowerCase()];

  if (Icon) {
    return <Icon className={className} aria-hidden />;
  }

  // Single emoji / short glyph saved directly as the icon value.
  if (value && value.length <= 4 && !/\s/.test(value)) {
    return (
      <span className={className} aria-hidden>
        {value}
      </span>
    );
  }

  return <MapPin className={className} aria-hidden />;
}
