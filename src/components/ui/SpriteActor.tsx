'use client';

import React from 'react';
import clsx from 'clsx';

export type SpriteCharacter = 'luffy' | 'chopper' | 'pulse';
export type SpriteActionMode = 'walk' | 'action';

interface SpriteActorProps {
  character: SpriteCharacter;
  mode?: SpriteActionMode;
  size?: number;
  flipX?: boolean;
  className?: string;
  alt?: string;
}

const SPRITE_SRCS: Record<SpriteCharacter, string> = {
  luffy: '/sprites/luffy-sprite.png',
  chopper: '/sprites/chopper-sprite.png',
  pulse: '/sprites/pulse-sprite.png'
};

/**
 * Renders a GPU-composited multi-frame pixel-art sprite character from a 6-frame sheet:
 * frames 0..3 = walk/sprint cycle (`sprite-walk`), frames 4..5 = inspect/sit/cheer (`sprite-action`).
 */
export function SpriteActor({
  character,
  mode = 'walk',
  size = 64,
  flipX = false,
  className,
  alt = ''
}: SpriteActorProps) {
  return (
    <div
      style={{ width: `${size}px`, height: `${size}px` }}
      className={clsx('relative overflow-hidden select-none shrink-0', className)}
      aria-hidden={!alt}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          transform: flipX ? 'scaleX(-1)' : undefined
        }}
        className="w-full h-full"
      >
        <img
          src={SPRITE_SRCS[character]}
          alt={alt}
          draggable={false}
          style={{
            width: '600%',
            maxWidth: 'none',
            height: '100%',
            imageRendering: 'pixelated'
          }}
          className={clsx(
            'block pointer-events-none',
            mode === 'walk' ? 'sprite-walk' : 'sprite-action'
          )}
        />
      </div>
    </div>
  );
}
