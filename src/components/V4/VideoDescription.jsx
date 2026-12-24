import React, { useMemo } from 'react';
import { trackSocialClick } from '../../utils/analytics';
import { AFFILIATE_LABEL, getDescriptionParts, linkRel } from '../../utils/descriptionParts';

/** Descripción del vídeo con los enlaces y los capítulos pulsables. `onSelectChapter` recibe el segundo del capítulo. */
export default function VideoDescription({ description, onSelectChapter }) {
  const parts = useMemo(() => getDescriptionParts(description), [description]);

  return parts.map((part, i) => {
    if (part.type === 'chapter') {
      return (
        <button
          key={i}
          type="button"
          onClick={() => onSelectChapter(part.seconds)}
          className="inline text-left py-0.5 text-cyan-300 hover:text-white hover:underline cursor-pointer"
        >
          {part.text}
        </button>
      );
    }
    if (part.type === 'link') {
      return (
        <React.Fragment key={i}>
          <a
            href={part.url}
            target={part.isInternal ? undefined : '_blank'}
            rel={part.isInternal ? undefined : linkRel(part)}
            onClick={() => trackSocialClick(`Enlace de la descripción: ${part.host}`)}
            className="text-cyan-400 hover:text-cyan-300 underline underline-offset-2 break-all"
          >
            {part.text}
          </a>
          {part.isAffiliate && <span className="text-zinc-400"> {AFFILIATE_LABEL}</span>}
        </React.Fragment>
      );
    }
    return part.text;
  });
}
