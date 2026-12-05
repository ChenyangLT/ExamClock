import { useEffect, useRef, useState } from 'react';
import type { BackgroundSettings } from '@shared/types';
import { fileUrl } from '../lib/api';
import { clamp } from '@shared/format';

interface BackgroundProps {
  settings: BackgroundSettings;
  slide: number;
  animations: boolean;
}

function resolveSource(settings: BackgroundSettings, slide: number): string {
  if (settings.mode === 'image' && settings.imagePath) {
    return fileUrl(settings.imagePath);
  }
  if (settings.mode === 'ppt' && settings.pptSlides.length > 0) {
    const index = Math.min(settings.pptSlides.length - 1, Math.max(0, Math.round(slide) - 1));
    return fileUrl(settings.pptSlides[index]);
  }
  return '';
}

export function Background({ settings, slide, animations }: BackgroundProps) {
  const [current, setCurrent] = useState('');
  const [previous, setPrevious] = useState('');

  const source = resolveSource(settings, slide);

  const currentRef = useRef('');

  useEffect(() => {
    if (!source) {
      currentRef.current = '';
      setPrevious('');
      setCurrent('');
      return;
    }
    if (currentRef.current === source) return;
    setPrevious(currentRef.current);
    currentRef.current = source;
    setCurrent(source);
  }, [source]);

  useEffect(() => {
    if (!previous) return;
    const id = window.setTimeout(() => setPrevious(''), 1100);
    return () => window.clearTimeout(id);
  }, [previous]);

  const dim = settings.mode === 'ppt' ? settings.pptDim : settings.imageDim;
  const blur = settings.mode === 'image' ? settings.imageBlur : 0;
  const isImage = settings.mode === 'image';

  return (
    <div className="background" style={{ backgroundColor: settings.mode === 'color' ? settings.color : '#000000' }}>
      {previous ? <img className="background-image is-leaving" src={previous} alt="" draggable={false} /> : null}
      {current ? (
        <img
          className={'background-image' + (animations && isImage && settings.imageZoom ? ' is-zoomed' : '')}
          src={current}
          alt=""
          draggable={false}
          style={blur > 0 ? { filter: 'blur(' + blur + 'px)', transform: 'scale(1.08)' } : undefined}
        />
      ) : null}
      {current ? (
        <div className="background-dim" style={{ background: 'rgba(0, 0, 0, ' + clamp(dim, 0, 0.9).toFixed(2) + ')' }} />
      ) : null}
      {current ? <div className="background-scrim" /> : null}
      <div className="background-vignette" />
    </div>
  );
}
