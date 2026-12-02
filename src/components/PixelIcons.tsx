import React from 'react';
import {
  CatGiftId,
  DecorItemId,
  FlameTechniqueId,
  isStockingSeason,
  MagicFireTheme,
  PaperKind,
  StickToolKind,
  WoodChoice,
} from '../fireplace/progression';

/**
 * Crisp 16x16 pixel-art icon of two crossed woodcutting axes forming an "X"
 * used instead of a browser "no" symbol whenever an item is unavailable.
 */
export const CrossedAxesIcon: React.FC<{ className?: string }> = ({
  className = 'w-3.5 h-3.5 shrink-0',
}) => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true" className={className}>
    <rect x="2" y="1" width="4" height="4" fill="#140905" />
    <rect x="10" y="1" width="4" height="4" fill="#140905" />
    <rect x="3" y="2" width="3" height="2" fill="#d6dde6" />
    <rect x="2" y="2" width="1" height="3" fill="#ffffff" />
    <rect x="10" y="2" width="3" height="2" fill="#d6dde6" />
    <rect x="13" y="2" width="1" height="3" fill="#ffffff" />
    <path d="M4 4h2v2H4zM6 6h2v2H6zM8 8h2v2H8zM10 10h2v2h-2zM12 12h2v2h-2z" fill="#b56b32" />
    <path d="M10 4h2v2h-2zM8 6h2v2H8zM6 8h2v2H6zM4 10h2v2H4zM2 12h2v2H2z" fill="#cf7f40" />
    <rect x="7" y="7" width="2" height="2" fill="#7a4119" />
  </svg>
);

/**
 * Black wrought-iron fire tool basket icon displayed when the sliding Tool Rack is rolled closed.
 */
export const WroughtIronBasketIcon: React.FC<{
  className?: string;
  open?: boolean;
  gilded?: boolean;
}> = ({ className = 'w-7 h-10 shrink-0', open = false, gilded = false }) => (
  <svg viewBox="0 0 16 24" shapeRendering="crispEdges" aria-hidden="true" className={className}>
    {/* Curved wrought-iron arch handle at top */}
    <rect x="4" y="1" width="8" height="1" fill={gilded ? '#ffd147' : '#4f4654'} />
    <rect x="3" y="2" width="1" height="4" fill={gilded ? '#c28b22' : '#2a242e'} />
    <rect x="12" y="2" width="1" height="4" fill={gilded ? '#ffd147' : '#4f4654'} />
    {/* Peeking poker loop & tool tips tucked inside the rolled iron basket */}
    <rect x="6" y="4" width="2" height="3" fill={gilded ? '#ffe066' : '#6b5247'} />
    <rect x="9" y="5" width="2" height="2" fill={gilded ? '#f2a93b' : '#9c6233'} />
    {/* Top riveted wrought-iron rim hoop */}
    <rect x="1" y="6" width="14" height="2" fill="#18141c" />
    <rect x="2" y="6" width="12" height="1" fill={gilded ? '#ffd84d' : open ? '#f29230' : '#5e505c'} />
    <rect x="3" y="7" width="1" height="1" fill={gilded ? '#fff3a8' : '#8f787e'} />
    <rect x="12" y="7" width="1" height="1" fill={gilded ? '#fff3a8' : '#8f787e'} />
    {/* Vertical wrought-iron basket ribs */}
    <rect x="2" y="8" width="12" height="12" fill="#0d0a0f" />
    <rect x="2" y="8" width="2" height="12" fill={gilded ? '#4a3614' : '#251f29'} />
    <rect x="5" y="8" width="2" height="12" fill={gilded ? '#36270e' : '#1b161f'} />
    <rect x="9" y="8" width="2" height="12" fill={gilded ? '#36270e' : '#1b161f'} />
    <rect x="12" y="8" width="2" height="12" fill={gilded ? '#4a3614' : '#251f29'} />
    {/* Subtle warm firelight gleam along left basket edge */}
    <rect x="2" y="9" width="1" height="10" fill={gilded ? '#ffe066' : open ? '#ff9f38' : '#7a4a2b'} />
    {/* Middle forged hoop strap */}
    <rect x="1" y="13" width="14" height="2" fill="#141017" />
    <rect x="2" y="13" width="12" height="1" fill={gilded ? '#e8b638' : '#4d424f'} />
    {/* Bottom heavy forged iron base + little feet */}
    <rect x="1" y="20" width="14" height="2" fill="#1b161f" />
    <rect x="2" y="20" width="12" height="1" fill={gilded ? '#d9a42e' : '#524654'} />
    <rect x="2" y="22" width="3" height="1" fill={gilded ? '#7a5210' : '#0b080d'} />
    <rect x="11" y="22" width="3" height="1" fill={gilded ? '#7a5210' : '#0b080d'} />
  </svg>
);

/**
 * Symmetrical black wrought-iron hearth menu handle icon displayed on the far-left edge
 * opposite the right-edge Tool Basket when the Tool Menu is minimised.
 */
export const HearthMenuTabIcon: React.FC<{ className?: string; hovered?: boolean }> = ({
  className = 'w-7 h-10 shrink-0',
  hovered = false,
}) => (
  <svg viewBox="0 0 16 24" shapeRendering="crispEdges" aria-hidden="true" className={className}>
    {/* Forged wrought-iron arch ring at top */}
    <rect x="4" y="1" width="8" height="1" fill="#4f4654" />
    <rect x="3" y="2" width="1" height="3" fill="#4f4654" />
    <rect x="12" y="2" width="1" height="3" fill="#2a242e" />
    {/* Top riveted wrought-iron plate header */}
    <rect x="1" y="5" width="14" height="2" fill="#18141c" />
    <rect x="2" y="5" width="12" height="1" fill={hovered ? '#f29230' : '#5e505c'} />
    <rect x="3" y="6" width="1" height="1" fill="#8f787e" />
    <rect x="12" y="6" width="1" height="1" fill="#8f787e" />
    {/* Forged iron body frame */}
    <rect x="2" y="7" width="12" height="13" fill="#0d0a0f" />
    <rect x="2" y="7" width="1" height="13" fill="#251f29" />
    <rect x="13" y="7" width="1" height="13" fill={hovered ? '#ff9f38' : '#7a4a2b'} />
    {/* Miniature Amiga Workbench menu bars + hearth flame glyph */}
    <rect x="4" y="9" width="8" height="2" fill={hovered ? '#ffd166' : '#c98842'} />
    <rect x="4" y="13" width="6" height="1" fill="#8f787e" />
    <rect x="4" y="15" width="8" height="1" fill="#b8a296" />
    <rect x="4" y="17" width="5" height="1" fill="#8f787e" />
    {/* Tiny glowing ember pip */}
    <rect x="10" y="17" width="2" height="2" fill={hovered ? '#ff6a1a' : '#b84214'} />
    {/* Bottom heavy forged iron base + feet */}
    <rect x="1" y="20" width="14" height="2" fill="#1b161f" />
    <rect x="2" y="20" width="12" height="1" fill="#524654" />
    <rect x="2" y="22" width="3" height="1" fill="#0b080d" />
    <rect x="11" y="22" width="3" height="1" fill="#0b080d" />
  </svg>
);

/**
 * Shared crisp 20x20 pixel-art SVG sprites for every tool on the Tool Rack & panel menu.
 */
export const ToolIcon: React.FC<{
  tool: StickToolKind;
  active?: boolean;
  gilded?: boolean;
  className?: string;
}> = ({ tool, active = false, gilded = false, className = 'w-6 h-6 shrink-0' }) => {
  if (tool === 'poker') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="8" y="1" width="4" height="1" fill={gilded ? '#ffd84d' : '#4f4652'} />
        <rect x="7" y="2" width="1" height="2" fill={gilded ? '#c28b22' : '#2c2630'} />
        <rect x="12" y="2" width="1" height="2" fill={gilded ? '#ffd84d' : '#4f4652'} />
        <rect x="8" y="4" width="4" height="1" fill={gilded ? '#a67214' : '#1b171f'} />
        <rect x="9" y="5" width="2" height="13" fill={gilded ? '#3a2b14' : '#131016'} />
        <rect
          x="8"
          y="5"
          width="1"
          height="12"
          fill={gilded ? '#ffe066' : active ? '#f59836' : '#634c43'}
        />
        <rect x="11" y="5" width="1" height="11" fill={gilded ? '#7a5416' : '#070508'} />
        <rect x="7" y="9" width="6" height="1" fill={gilded ? '#ffd84d' : '#3a323e'} />
        <rect x="5" y="14" width="4" height="2" fill={gilded ? '#b57e18' : '#131016'} />
        <rect
          x="5"
          y="13"
          width="1"
          height="2"
          fill={gilded ? '#fff3a8' : active ? '#ff9e38' : '#4a404c'}
        />
        <rect
          x="9"
          y="17"
          width="2"
          height="2"
          fill={gilded ? '#ffe066' : active ? '#ff8e24' : '#3a313d'}
        />
      </svg>
    );
  }

  if (tool === 'pointy_stick') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        {/* Sharply whittled wooden / gilded spear point */}
        <rect x="9" y="1" width="2" height="2" fill={gilded ? '#fff3a8' : active ? '#ffd166' : '#faf0d7'} />
        <rect x="8" y="3" width="4" height="2" fill={gilded ? '#ffd147' : '#e8c692'} />
        <rect x="9" y="3" width="2" height="2" fill={gilded ? '#fff3a8' : '#faf0d7'} />
        <rect x="8" y="5" width="4" height="2" fill={gilded ? '#c28b22' : '#c79558'} />
        {/* Bark-wrapped carved wooden shaft */}
        <rect x="8" y="7" width="4" height="12" fill="#2b150c" />
        <rect x="9" y="7" width="2" height="12" fill="#7a4523" />
        <rect x="8" y="7" width="1" height="11" fill={gilded ? '#e8b638' : '#b8763e'} />
        {gilded && <rect x="8" y="10" width="4" height="1" fill="#ffd84d" />}
        {/* Tiny twig notch */}
        <rect x="11" y="12" width="2" height="1" fill="#593018" />
      </svg>
    );
  }

  if (tool === 'petting_hand') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        {/* Cozy burgundy knitted cuff */}
        <rect x="6" y="14" width="8" height="4" fill="#3a161e" />
        <rect x="7" y="15" width="6" height="2" fill="#8c2d3b" />
        <rect x="7" y="14" width="6" height="1" fill="#b84a58" />
        {/* Open warm petting hand */}
        <rect x="5" y="7" width="10" height="7" fill="#4a281c" />
        <rect x="6" y="8" width="8" height="6" fill="#f0ba92" />
        <rect x="7" y="9" width="6" height="4" fill="#ffd4b3" />
        {/* Gentle fingers & thumb */}
        <rect x="5" y="3" width="2" height="5" fill="#f0ba92" />
        <rect x="8" y="2" width="2" height="6" fill="#ffd4b3" />
        <rect x="11" y="2" width="2" height="6" fill="#ffd4b3" />
        <rect x="14" y="4" width="2" height="5" fill="#e0a47c" />
        <rect x="3" y="9" width="3" height="3" fill="#f0ba92" />
        {/* Warm little heart sparkle when active */}
        {active && <rect x="9" y="10" width="2" height="2" fill="#ff7aa8" />}
      </svg>
    );
  }

  if (tool === 'cat_wand') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        {/* Carved wooden wand diagonal shaft */}
        <path d="M3 16h2v2H3zM5 14h2v2H5zM7 12h2v2H7zM9 10h2v2H9zM11 8h2v2h-2zM13 6h2v2h-2z" fill="#b8763e" />
        <path d="M4 17h2v1H4zM6 15h2v1H6zM8 13h2v1H8zM10 11h2v1h-2zM12 9h2v1h-2z" fill="#6b391a" />
        {/* Wand eyelet + dangling cat string */}
        <rect x="14" y="5" width="2" height="2" fill="#ffd84d" />
        <rect x="15" y="7" width="1" height="4" fill="#f0e4d4" />
        <rect x="14" y="11" width="1" height="2" fill="#f0e4d4" />
        {/* Brass jingle bell */}
        <rect x="13" y="12" width="3" height="2" fill="#ffd84d" />
        <rect x="14" y="13" width="1" height="1" fill="#8f5a10" />
        {/* Colorful feathered pom-pom lure */}
        <rect x="12" y="14" width="5" height="3" fill="#ff5ca8" />
        <rect x="11" y="15" width="2" height="3" fill="#5ce8d8" />
        <rect x="15" y="15" width="3" height="3" fill="#ffe066" />
        <rect x="13" y="16" width="2" height="3" fill="#ff3b7f" />
      </svg>
    );
  }

  if (tool === 'monkey_hand') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="9" y="11" width="2" height="8" fill="#7a4523" />
        <rect x="8" y="11" width="1" height="8" fill="#b5743c" />
        <rect x="7" y="10" width="6" height="2" fill="#a82626" />
        <rect x="6" y="6" width="8" height="4" fill="#633a22" />
        <rect x="7" y="7" width="6" height="2" fill="#c9976f" />
        <rect x="5" y="3" width="2" height="3" fill="#633a22" />
        <rect x="5" y="2" width="2" height="1" fill="#c9976f" />
        <rect x="8" y="2" width="2" height="4" fill="#633a22" />
        <rect x="8" y="1" width="2" height="1" fill="#c9976f" />
        <rect x="11" y="2" width="2" height="4" fill="#633a22" />
        <rect x="11" y="1" width="2" height="1" fill="#c9976f" />
        <rect x="14" y="4" width="2" height="3" fill="#633a22" />
        <rect x="14" y="3" width="2" height="1" fill="#c9976f" />
        <rect x="3" y="7" width="3" height="2" fill="#c9976f" />
      </svg>
    );
  }

  if (tool === 'marshmallow') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="9" y="10" width="2" height="9" fill="#7a4523" />
        <rect x="8" y="10" width="1" height="9" fill="#b8763e" />
        <rect x="5" y="3" width="10" height="8" fill="#180d09" />
        <rect x="6" y="4" width="8" height="6" fill="#fcf6ea" />
        <rect x="6" y="8" width="8" height="2" fill="#d9c6b4" />
        <rect x="7" y="5" width="3" height="2" fill={active ? '#e59a42' : '#ffffff'} />
        <rect x="11" y="6" width="2" height="2" fill="#edd4b2" />
      </svg>
    );
  }

  if (tool === 'wiener') {
    // Longer curved flexible campfire sausage on a stick!
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="9" y="9" width="2" height="10" fill="#7a4523" />
        <rect x="8" y="9" width="1" height="10" fill="#b8763e" />
        {/* Long arched drooping sausage */}
        <rect x="1" y="7" width="3" height="4" fill="#1d0b08" />
        <rect x="3" y="5" width="4" height="5" fill="#1d0b08" />
        <rect x="6" y="4" width="8" height="5" fill="#1d0b08" />
        <rect x="13" y="5" width="4" height="5" fill="#1d0b08" />
        <rect x="16" y="7" width="3" height="4" fill="#1d0b08" />

        <rect x="2" y="8" width="2" height="2" fill="#d15c44" />
        <rect x="4" y="6" width="3" height="3" fill="#d15c44" />
        <rect x="7" y="5" width="6" height="3" fill="#d15c44" />
        <rect x="13" y="6" width="3" height="3" fill="#d15c44" />
        <rect x="16" y="8" width="2" height="2" fill="#d15c44" />

        {/* Highlight ridge & grill marks */}
        <rect x="7" y="5" width="6" height="1" fill="#f28a70" />
        <rect x="5" y="7" width="1" height="2" fill="#4a160c" />
        <rect x="9" y="6" width="1" height="2" fill="#4a160c" />
        <rect x="13" y="7" width="1" height="2" fill="#4a160c" />
      </svg>
    );
  }

  if (tool === 'smores') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="9" y="11" width="2" height="8" fill="#7a4523" />
        <rect x="8" y="11" width="1" height="8" fill="#b8763e" />
        <rect x="4" y="2" width="12" height="10" fill="#1a0c08" />
        <rect x="5" y="3" width="10" height="2" fill="#d69a4e" />
        <rect x="5" y="5" width="10" height="2" fill="#472114" />
        <rect x="7" y="7" width="2" height="1" fill="#3b190e" />
        <rect x="5" y="7" width="10" height="2" fill="#faf4e8" />
        <rect x="5" y="9" width="10" height="2" fill="#c78a40" />
      </svg>
    );
  }

  if (tool === 'chestnut') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="9" y="11" width="2" height="8" fill="#7a4523" />
        <rect x="8" y="11" width="1" height="8" fill="#b8763e" />
        {/* Pointed glossy chestnut shell with scored X */}
        <rect x="9" y="2" width="2" height="1" fill="#1a0b06" />
        <rect x="7" y="3" width="6" height="2" fill="#1a0b06" />
        <rect x="5" y="5" width="10" height="6" fill="#1a0b06" />
        <rect x="6" y="11" width="8" height="1" fill="#1a0b06" />
        <rect x="8" y="3" width="4" height="2" fill="#7c3818" />
        <rect x="6" y="5" width="8" height="5" fill="#7c3818" />
        <rect x="7" y="5" width="3" height="2" fill="#b55d2c" />
        {/* Pale nutty base & scored golden crack */}
        <rect x="7" y="10" width="6" height="1" fill="#d4aa74" />
        <rect x="9" y="7" width="2" height="1" fill="#f5cc78" />
        <rect x="10" y="8" width="2" height="1" fill="#f5cc78" />
      </svg>
    );
  }

  if (tool === 'apple') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="9" y="12" width="2" height="7" fill="#7a4523" />
        <rect x="8" y="12" width="1" height="7" fill="#b8763e" />
        {/* Stem + leaf */}
        <rect x="9" y="1" width="2" height="2" fill="#4f2d14" />
        <rect x="11" y="2" width="3" height="2" fill="#3a9436" />
        {/* Crisp crimson-gold hearth apple */}
        <rect x="5" y="3" width="10" height="9" fill="#1d0908" />
        <rect x="4" y="4" width="12" height="7" fill="#1d0908" />
        <rect x="5" y="4" width="10" height="7" fill="#cc2c22" />
        <rect x="6" y="3" width="3" height="1" fill="#cc2c22" />
        <rect x="11" y="3" width="3" height="1" fill="#cc2c22" />
        <rect x="6" y="11" width="8" height="1" fill="#991a14" />
        {/* Gloss highlight */}
        <rect x="6" y="5" width="2" height="3" fill="#ff7d63" />
        <rect x="7" y="5" width="1" height="1" fill="#ffd9a0" />
      </svg>
    );
  }

  if (tool === 'bannock') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="9" y="11" width="2" height="8" fill="#7a4523" />
        <rect x="8" y="11" width="1" height="8" fill="#b8763e" />
        {/* Twisted golden campfire bannock bread wrapped around stick */}
        <rect x="4" y="3" width="12" height="9" fill="#1c0f08" />
        <rect x="5" y="4" width="10" height="7" fill="#e0b66c" />
        <rect x="6" y="3" width="8" height="1" fill="#c7964a" />
        {/* Spiral twist bands & crust */}
        <rect x="5" y="5" width="10" height="1" fill="#a86d28" />
        <rect x="5" y="8" width="10" height="1" fill="#a86d28" />
        <rect x="6" y="4" width="6" height="1" fill="#fae2a8" />
        <rect x="7" y="6" width="5" height="2" fill="#f3d28e" />
        <rect x="6" y="9" width="7" height="2" fill="#cfa054" />
      </svg>
    );
  }

  if (tool === 'rat') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="9" y="10" width="2" height="9" fill="#7a4523" />
        <rect x="8" y="10" width="1" height="9" fill="#b8763e" />
        <rect x="3" y="4" width="12" height="7" fill="#170d0a" />
        <rect x="5" y="5" width="9" height="5" fill="#846858" />
        <rect x="6" y="8" width="6" height="2" fill="#a88c7a" />
        <rect x="3" y="6" width="2" height="3" fill="#846858" />
        <rect x="2" y="7" width="1" height="1" fill="#d98c8c" />
        <rect x="5" y="3" width="2" height="2" fill="#c98888" />
        <rect x="4" y="6" width="1" height="1" fill="#120808" />
        <rect x="14" y="7" width="3" height="1" fill="#b57b76" />
        <rect x="16" y="8" width="1" height="2" fill="#b57b76" />
      </svg>
    );
  }

  if (tool === 'voodoo') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="9" y="13" width="2" height="6" fill="#7a4523" />
        <rect x="8" y="13" width="1" height="6" fill="#b8763e" />
        <rect x="6" y="1" width="8" height="6" fill="#170c0a" />
        <rect x="7" y="2" width="6" height="4" fill="#c29a66" />
        <rect x="8" y="3" width="1" height="1" fill={active ? '#e066ff' : '#241429'} />
        <rect x="11" y="3" width="1" height="1" fill={active ? '#e066ff' : '#241429'} />
        <rect x="3" y="7" width="14" height="2" fill="#8e6a40" />
        <rect x="7" y="7" width="6" height="5" fill="#c29a66" />
        <rect x="7" y="12" width="2" height="2" fill="#8e6a40" />
        <rect x="11" y="12" width="2" height="2" fill="#8e6a40" />
        <rect x="14" y="4" width="2" height="1" fill="#ff3b5c" />
        <rect x="4" y="5" width="2" height="1" fill="#52c4ff" />
      </svg>
    );
  }

  // The ONE Ring
  return (
    <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
      <rect x="9" y="11" width="2" height="8" fill="#141216" />
      <rect x="8" y="11" width="1" height="8" fill={active ? '#ff9c38' : '#3a323e'} />
      <rect x="6" y="2" width="8" height="2" fill="#dea820" />
      <rect x="8" y="2" width="4" height="2" fill="#ffe05c" />
      <rect x="6" y="9" width="8" height="2" fill="#dea820" />
      <rect x="4" y="4" width="2" height="5" fill="#dea820" />
      <rect x="14" y="4" width="2" height="5" fill="#dea820" />
      <rect x="7" y="2" width="1" height="1" fill={active ? '#ff5900' : '#ff9914'} />
      <rect x="12" y="9" width="1" height="1" fill={active ? '#ff5900' : '#ff9914'} />
      {active && <rect x="15" y="2" width="1" height="1" fill="#ffd24c" />}
    </svg>
  );
};

export const WoodIcon: React.FC<{ choice: WoodChoice; className?: string }> = ({
  choice,
  className = 'w-6 h-6 shrink-0',
}) => {
  if (choice === 'mixed') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="2" y="11" width="14" height="5" fill="#4f2915" />
        <rect x="3" y="12" width="10" height="3" fill="#824926" />
        <rect x="13" y="12" width="2" height="3" fill="#d9aa73" />
        <rect x="4" y="5" width="13" height="5" fill="#3a2014" />
        <rect x="5" y="6" width="9" height="3" fill="#cfc2b0" />
        <rect x="7" y="7" width="3" height="1" fill="#332620" />
        <rect x="14" y="6" width="2" height="3" fill="#e8c79b" />
      </svg>
    );
  }
  if (choice === 'coal') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="4" y="5" width="12" height="10" fill="#0d0a0f" />
        <rect x="5" y="6" width="10" height="8" fill="#211c26" />
        <rect x="6" y="7" width="4" height="3" fill="#3c3445" />
        <rect x="10" y="11" width="4" height="2" fill="#e85b14" />
        <rect x="11" y="11" width="2" height="1" fill="#ffc947" />
      </svg>
    );
  }
  if (choice === 'birch_split') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="2" y="7" width="16" height="7" fill="#241a16" />
        <rect x="3" y="8" width="11" height="5" fill="#e8dfd1" />
        <rect x="5" y="9" width="3" height="1" fill="#2b211c" />
        <rect x="9" y="11" width="4" height="1" fill="#2b211c" />
        <rect x="14" y="8" width="3" height="5" fill="#d6a56b" />
      </svg>
    );
  }
  if (choice === 'split_plank') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="2" y="8" width="16" height="5" fill="#4a230e" />
        <rect x="3" y="9" width="12" height="3" fill="#cf813c" />
        <rect x="4" y="9" width="10" height="1" fill="#f0b065" />
        <rect x="15" y="9" width="2" height="3" fill="#fae0ad" />
      </svg>
    );
  }
  if (choice === 'charred_knot') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="2" y="6" width="16" height="8" fill="#140c0a" />
        <rect x="3" y="7" width="12" height="6" fill="#38221d" />
        <rect x="7" y="8" width="4" height="4" fill="#1f110e" />
        <rect x="8" y="9" width="2" height="2" fill="#e05a14" />
        <rect x="15" y="7" width="2" height="6" fill="#633c29" />
      </svg>
    );
  }
  if (choice === 'split_wedge') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="2" y="7" width="16" height="7" fill="#3b1b0f" />
        <rect x="3" y="8" width="11" height="5" fill="#a84e27" />
        <rect x="4" y="8" width="9" height="2" fill="#d4723b" />
        <rect x="14" y="8" width="3" height="5" fill="#edc087" />
      </svg>
    );
  }
  // round_oak
  return (
    <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
      <rect x="2" y="6" width="16" height="8" fill="#2b1409" />
      <rect x="3" y="7" width="11" height="6" fill="#6e3c1e" />
      <rect x="4" y="8" width="9" height="2" fill="#8f532c" />
      <rect x="14" y="7" width="3" height="6" fill="#d4a46a" />
      <rect x="15" y="9" width="1" height="2" fill="#9c6b39" />
    </svg>
  );
};

export const StorageContainerIcon: React.FC<{
  variant?: 'left' | 'right';
  filledSegments?: number;
  className?: string;
}> = ({ variant = 'left', filledSegments = 2, className = 'w-6 h-6 shrink-0' }) => {
  const stockingSeason = isStockingSeason();
  const filled = Math.max(0, Math.min(4, Math.floor(filledSegments)));

  if (stockingSeason) {
    const mainCol = variant === 'left' ? '#c92626' : '#236e37';
    const segColors =
      variant === 'left'
        ? ['#ffd147', '#2fa84f', '#48b8ff', '#f5f0e1']
        : ['#e63232', '#ffd147', '#48b8ff', '#f5f0e1'];
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        {/* Fluffy white cuff */}
        <rect x="6" y="1" width="8" height="2" fill="#f2e8dc" />
        <rect x="6" y="3" width="8" height="1" fill="#cfc0b0" />
        {/* Stocking leg + foot */}
        <rect x="6" y="4" width="7" height="9" fill={mainCol} />
        <rect x="6" y="13" width="10" height="5" fill={mainCol} />
        <rect x="14" y="13" width="2" height="5" fill="#f2e8dc" />
        {/* 1 festive color segment per stored object (bottom-up: 1..4) */}
        {filled >= 1 && <rect x="6" y="15" width="8" height="2" fill={segColors[0]} />}
        {filled >= 2 && <rect x="6" y="11" width="7" height="2" fill={segColors[1]} />}
        {filled >= 3 && <rect x="6" y="8" width="7" height="2" fill={segColors[2]} />}
        {filled >= 4 && <rect x="6" y="5" width="7" height="2" fill={segColors[3]} />}
      </svg>
    );
  }
  // Burlap Sack: 1 brown, green, or beige segment per stored object (bottom-up: 1..4)
  const mainCol = variant === 'left' ? '#8c683e' : '#805e37';
  const segColors =
    variant === 'left'
      ? ['#4d2912', '#3f6e34', '#e6d2aa', '#4d2912']
      : ['#3f6e34', '#e6d2aa', '#4d2912', '#3f6e34'];
  return (
    <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
      <rect x="7" y="1" width="6" height="2" fill="#b8915c" />
      <rect x="6" y="3" width="8" height="2" fill="#3b2110" />
      <rect x="4" y="5" width="12" height="13" fill="#4a321a" />
      <rect x="5" y="6" width="10" height="11" fill={mainCol} />
      {filled >= 1 && <rect x="5" y="15" width="10" height="2" fill={segColors[0]} />}
      {filled >= 2 && <rect x="5" y="12" width="10" height="2" fill={segColors[1]} />}
      {filled >= 3 && <rect x="5" y="9" width="10" height="2" fill={segColors[2]} />}
      {filled >= 4 && <rect x="5" y="6" width="10" height="2" fill={segColors[3]} />}
    </svg>
  );
};

export const DecorIcon: React.FC<{ id: DecorItemId; className?: string }> = ({
  id,
  className = 'w-6 h-6 shrink-0',
}) => {
  if (id === 'stocking_left') return <StorageContainerIcon variant="left" className={className} />;
  if (id === 'stocking_right') return <StorageContainerIcon variant="right" className={className} />;

  if (id === 'garland') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="1" y="6" width="18" height="4" fill="#153a1d" />
        <rect x="3" y="9" width="14" height="4" fill="#276332" />
        <rect x="6" y="12" width="8" height="2" fill="#1b4724" />
        <rect x="5" y="8" width="2" height="2" fill="#e63029" />
        <rect x="10" y="10" width="2" height="2" fill="#ff5940" />
        <rect x="14" y="8" width="2" height="2" fill="#e63029" />
      </svg>
    );
  }

  if (id === 'candle_left' || id === 'candle_right') {
    const h = id === 'candle_left' ? 9 : 7;
    const topY = 16 - h;
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="9" y={topY - 5} width="2" height="3" fill="#ff8814" />
        <rect x="9" y={topY - 3} width="2" height="2" fill="#ffe45e" />
        <rect x="9" y={topY - 1} width="1" height="1" fill="#1a1210" />
        <rect x="7" y={topY} width="6" height={h} fill="#f0dec2" />
        <rect x="11" y={topY} width="2" height={h} fill="#c7ab87" />
        <rect x="5" y="16" width="10" height="2" fill="#3a252d" />
      </svg>
    );
  }

  if (id === 'lights') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="1" y="7" width="18" height="2" fill="#141016" />
        <rect x="3" y="9" width="3" height="4" fill="#ff5947" />
        <rect x="8" y="10" width="3" height="4" fill="#ffd644" />
        <rect x="13" y="9" width="3" height="4" fill="#4be37b" />
        <rect x="4" y="10" width="1" height="1" fill="#fff9e6" />
        <rect x="9" y="11" width="1" height="1" fill="#fff9e6" />
        <rect x="14" y="10" width="1" height="1" fill="#fff9e6" />
      </svg>
    );
  }

  if (id === 'pumpkin') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="8" y="3" width="4" height="2" fill="#2f6e27" />
        <rect x="3" y="5" width="14" height="12" fill="#c94f12" />
        <rect x="5" y="5" width="10" height="11" fill="#eb6b1a" />
        <rect x="8" y="5" width="4" height="11" fill="#ff8424" />
        <rect x="6" y="8" width="2" height="2" fill="#ffe866" />
        <rect x="12" y="8" width="2" height="2" fill="#ffe866" />
        <rect x="6" y="12" width="8" height="2" fill="#ffe866" />
        <rect x="9" y="12" width="2" height="2" fill="#8a2f0b" />
      </svg>
    );
  }

  if (id === 'tinsel') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="1" y="6" width="18" height="2" fill="#d4a64a" />
        <rect x="3" y="8" width="14" height="2" fill="#fff4c2" />
        <rect x="4" y="10" width="4" height="4" fill="#e83333" />
        <rect x="12" y="10" width="4" height="4" fill="#38a3ff" />
        <rect x="5" y="11" width="1" height="1" fill="#ffffff" />
        <rect x="13" y="11" width="1" height="1" fill="#ffffff" />
      </svg>
    );
  }

  if (id === 'potion_red') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="8" y="3" width="4" height="3" fill="#c7b8a8" />
        <rect x="6" y="6" width="8" height="10" fill="#21110b" />
        <rect x="7" y="7" width="6" height="8" fill="#d92338" />
        <rect x="8" y="8" width="2" height="3" fill="#ff7888" />
      </svg>
    );
  }

  // potion_blue
  return (
    <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
      <rect x="8" y="2" width="4" height="3" fill="#c7b8a8" />
      <rect x="6" y="5" width="8" height="12" fill="#21110b" />
      <rect x="7" y="6" width="6" height="10" fill="#2694f5" />
      <rect x="8" y="8" width="2" height="3" fill="#9ce6ff" />
    </svg>
  );
};

export const PaperIcon: React.FC<{ kind: PaperKind; className?: string }> = ({
  kind,
  className = 'w-6 h-6 shrink-0',
}) => {
  if (kind === 'newspaper') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="3" y="3" width="14" height="14" fill="#241c1a" />
        <rect x="4" y="4" width="12" height="12" fill="#ddd2be" />
        <rect x="5" y="5" width="10" height="2" fill="#2e2724" />
        <rect x="5" y="9" width="4" height="4" fill="#6e645c" />
        <rect x="10" y="9" width="5" height="1" fill="#4f4640" />
        <rect x="10" y="11" width="5" height="1" fill="#4f4640" />
        <rect x="10" y="13" width="4" height="1" fill="#4f4640" />
      </svg>
    );
  }
  if (kind === 'flyer') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="3" y="3" width="14" height="14" fill="#241016" />
        <rect x="4" y="4" width="12" height="12" fill="#ffd84d" />
        <rect x="5" y="5" width="10" height="3" fill="#e63529" />
        <rect x="6" y="10" width="8" height="4" fill="#2b8fff" />
        <rect x="7" y="11" width="6" height="2" fill="#fff8d6" />
      </svg>
    );
  }
  // overdue bills
  return (
    <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
      <rect x="4" y="2" width="12" height="16" fill="#211414" />
      <rect x="5" y="3" width="10" height="14" fill="#f5ede4" />
      <rect x="6" y="5" width="8" height="2" fill="#cc2222" />
      <rect x="6" y="9" width="8" height="1" fill="#5e5450" />
      <rect x="6" y="11" width="6" height="1" fill="#5e5450" />
      <rect x="9" y="13" width="5" height="2" fill="#cc2222" />
    </svg>
  );
};

export const MagicFireIcon: React.FC<{ theme: MagicFireTheme; className?: string }> = ({
  theme,
  className = 'w-6 h-6 shrink-0',
}) => {
  const palette: Record<MagicFireTheme, [string, string, string]> = {
    classic: ['#c9340e', '#f28016', '#ffe45e'],
    emerald: ['#147a37', '#32e66b', '#b8ffd0'],
    cobalt: ['#1847b8', '#3ba3ff', '#c2ebff'],
    violet: ['#6e1b99', '#d44dff', '#f5c2ff'],
    prismatic: ['#e8384f', '#ffd138', '#45d4ff'],
  };
  const [outer, mid, core] = palette[theme];
  return (
    <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
      <rect x="8" y="2" width="4" height="3" fill={outer} />
      <rect x="6" y="5" width="8" height="4" fill={outer} />
      <rect x="4" y="9" width="12" height="6" fill={outer} />
      <rect x="6" y="15" width="8" height="2" fill={outer} />
      <rect x="7" y="7" width="6" height="8" fill={mid} />
      <rect x="6" y="10" width="8" height="5" fill={mid} />
      <rect x="8" y="10" width="4" height="5" fill={core} />
    </svg>
  );
};

export const SparklesIcon: React.FC<{ active?: boolean; className?: string }> = ({
  active = false,
  className = 'w-6 h-6 shrink-0',
}) => (
  <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
    <rect x="9" y="2" width="2" height="10" fill={active ? '#fff4b8' : '#a8968a'} />
    <rect x="5" y="6" width="10" height="2" fill={active ? '#fff4b8' : '#a8968a'} />
    <rect x="14" y="11" width="2" height="6" fill={active ? '#ffd166' : '#7a6960'} />
    <rect x="12" y="13" width="6" height="2" fill={active ? '#ffd166' : '#7a6960'} />
    <rect x="4" y="13" width="2" height="4" fill={active ? '#78e6ff' : '#6b5c54'} />
    <rect x="3" y="14" width="4" height="2" fill={active ? '#78e6ff' : '#6b5c54'} />
  </svg>
);

/**
 * Crisp 20x20 pixel-art icons representing the 6 procedural flame techniques + Hybrid Composite mode.
 */
export const FlameTechniqueIcon: React.FC<{
  technique: FlameTechniqueId;
  className?: string;
}> = ({ technique, className = 'w-6 h-6 shrink-0' }) => {
  if (technique === 'noise_droplet') {
    // Triangle + semicircle droplet with 4D noise horizontal wave lines
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="9" y="2" width="2" height="2" fill="#ffd24c" />
        <rect x="8" y="4" width="4" height="2" fill="#ff941a" />
        <rect x="6" y="6" width="8" height="3" fill="#e8580e" />
        <rect x="5" y="9" width="10" height="6" fill="#c9340e" />
        <rect x="6" y="15" width="8" height="2" fill="#c9340e" />
        <rect x="8" y="17" width="4" height="1" fill="#8c1a08" />
        {/* 4D distortion wave dashes scaling upward */}
        <rect x="3" y="4" width="3" height="1" fill="#78e6ff" />
        <rect x="14" y="3" width="3" height="1" fill="#78e6ff" />
        <rect x="13" y="6" width="4" height="1" fill="#a8f2ff" />
        <rect x="7" y="10" width="6" height="4" fill="#ff9e22" />
        <rect x="8" y="12" width="4" height="3" fill="#fff294" />
      </svg>
    );
  }

  if (technique === 'layered_bounds') {
    // Strictly nested 4-layer clamped droplet hierarchy
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        {/* Outer crimson layer */}
        <rect x="9" y="1" width="2" height="2" fill="#b81e0c" />
        <rect x="7" y="3" width="6" height="3" fill="#b81e0c" />
        <rect x="5" y="6" width="10" height="4" fill="#b81e0c" />
        <rect x="4" y="10" width="12" height="6" fill="#b81e0c" />
        <rect x="6" y="16" width="8" height="2" fill="#b81e0c" />
        {/* Clamped mid-orange layer */}
        <rect x="9" y="4" width="2" height="2" fill="#f27410" />
        <rect x="7" y="6" width="6" height="4" fill="#f27410" />
        <rect x="6" y="10" width="8" height="6" fill="#f27410" />
        {/* Clamped inner-yellow layer */}
        <rect x="9" y="7" width="2" height="2" fill="#ffd236" />
        <rect x="8" y="9" width="4" height="6" fill="#ffd236" />
        {/* Clamped white-hot core */}
        <rect x="9" y="11" width="2" height="4" fill="#fffce0" />
      </svg>
    );
  }

  if (technique === 'voronoi_scroll') {
    // Voronoi mosaic pixel blocks inside flame + upward UV scroll chevrons
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="8" y="2" width="4" height="3" fill="#ff7314" />
        <rect x="5" y="5" width="4" height="4" fill="#d93b0e" />
        <rect x="10" y="5" width="5" height="3" fill="#ff9e1c" />
        <rect x="4" y="10" width="5" height="4" fill="#f26b10" />
        <rect x="10" y="9" width="6" height="4" fill="#ffd238" />
        <rect x="6" y="14" width="4" height="3" fill="#ff9e1c" />
        <rect x="11" y="14" width="4" height="3" fill="#fff094" />
        {/* Upward UV scroll arrow on right */}
        <rect x="16" y="3" width="2" height="5" fill="#78e6ff" />
        <rect x="15" y="4" width="4" height="1" fill="#78e6ff" />
        <rect x="16" y="2" width="2" height="1" fill="#ffffff" />
      </svg>
    );
  }

  if (technique === 'cylinder_wrap') {
    // 3D barber-pole cylindrical flame column with diagonal spiral bands
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        {/* Cylinder body & rim shading */}
        <rect x="5" y="3" width="10" height="14" fill="#7a1608" />
        <rect x="6" y="2" width="8" height="16" fill="#c9340e" />
        <rect x="8" y="2" width="4" height="16" fill="#e8580e" />
        {/* Helical barber-pole flame ribbons wrapping diagonally */}
        <path d="M6 5h3v2H6zM9 7h3v2H9zM12 9h2v2h-2z" fill="#ffd236" />
        <path d="M6 11h3v2H6zM9 13h3v2H9zM12 15h2v2h-2z" fill="#ffd236" />
        <rect x="9" y="7" width="2" height="2" fill="#fffce0" />
        <rect x="9" y="13" width="2" height="2" fill="#fffce0" />
        {/* Subtle top/bottom cylinder ellipse caps */}
        <rect x="6" y="2" width="8" height="1" fill="#ff9c38" />
        <rect x="6" y="17" width="8" height="1" fill="#4f0d06" />
      </svg>
    );
  }

  if (technique === 'ca_particles') {
    // Rising CPU cellular automaton & particle swarm
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        {/* Coal base */}
        <rect x="4" y="15" width="12" height="3" fill="#a8220c" />
        <rect x="6" y="15" width="8" height="2" fill="#ff841a" />
        {/* Discrete rising CA pixel particles */}
        <rect x="5" y="12" width="2" height="2" fill="#f26b10" />
        <rect x="8" y="11" width="3" height="3" fill="#ffd236" />
        <rect x="12" y="12" width="2" height="2" fill="#ff9e1c" />
        <rect x="6" y="8" width="2" height="2" fill="#ffd236" />
        <rect x="10" y="7" width="2" height="3" fill="#fff094" />
        <rect x="14" y="9" width="2" height="2" fill="#e8580e" />
        <rect x="8" y="4" width="2" height="2" fill="#ff9e1c" />
        <rect x="12" y="4" width="2" height="2" fill="#ffd236" />
        <rect x="9" y="2" width="2" height="1" fill="#fffce0" />
      </svg>
    );
  }

  if (technique === 'nested_fx') {
    // Chained Emitter -> Grow Edges -> Echo -> Roughen Edges progression
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        {/* Echo ghost shadow */}
        <rect x="6" y="4" width="8" height="12" fill="#6b140e" />
        {/* Grow-edges merged silhouette with jagged roughen spikes */}
        <rect x="9" y="1" width="2" height="3" fill="#ff7314" />
        <rect x="5" y="5" width="2" height="2" fill="#d9340e" />
        <rect x="13" y="4" width="2" height="3" fill="#d9340e" />
        <rect x="6" y="6" width="8" height="9" fill="#f26b10" />
        <rect x="4" y="10" width="12" height="5" fill="#d9340e" />
        <rect x="7" y="8" width="6" height="7" fill="#ffd236" />
        {/* Emitter core dots inside */}
        <rect x="8" y="12" width="2" height="2" fill="#fffce0" />
        <rect x="11" y="10" width="2" height="2" fill="#fffce0" />
      </svg>
    );
  }

  // hybrid (All 6 Composite master emblem)
  return (
    <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
      <rect x="9" y="1" width="2" height="3" fill="#ff5410" />
      <rect x="6" y="4" width="8" height="3" fill="#d9340e" />
      <rect x="4" y="7" width="12" height="7" fill="#c92e0c" />
      <rect x="6" y="14" width="8" height="3" fill="#a81d08" />
      <rect x="7" y="6" width="6" height="9" fill="#ff8f1c" />
      <rect x="8" y="8" width="4" height="7" fill="#ffe04c" />
      <rect x="9" y="10" width="2" height="4" fill="#ffffff" />
      {/* Corner spark accents */}
      <rect x="2" y="4" width="2" height="2" fill="#ffd24c" />
      <rect x="16" y="5" width="2" height="2" fill="#78e6ff" />
    </svg>
  );
};

/**
 * Colorful coiled plastic cat spring toy icon (tosses onto hearth to distract the cat).
 */
export const CatSpringIcon: React.FC<{ className?: string }> = ({
  className = 'w-6 h-6 shrink-0',
}) => (
  <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
    <rect x="2" y="6" width="3" height="8" fill="#180d14" />
    <rect x="3" y="7" width="2" height="6" fill="#ff5ca8" />
    <rect x="5" y="5" width="3" height="10" fill="#180d14" />
    <rect x="6" y="6" width="2" height="8" fill="#5ce8d8" />
    <rect x="9" y="5" width="3" height="10" fill="#180d14" />
    <rect x="10" y="6" width="2" height="8" fill="#ffe066" />
    <rect x="13" y="5" width="3" height="10" fill="#180d14" />
    <rect x="14" y="6" width="2" height="8" fill="#ff5ca8" />
    <rect x="16" y="7" width="2" height="6" fill="#5ce8d8" />
    {/* Diagonal wire highlights */}
    <rect x="4" y="7" width="2" height="1" fill="#ffffff" />
    <rect x="8" y="6" width="2" height="1" fill="#ffffff" />
    <rect x="12" y="6" width="2" height="1" fill="#ffffff" />
  </svg>
);

/**
 * Crisp 20x20 pixel-art sprites for rare gifts brought by the fat cat as Cat Favor grows.
 */
export const CatGiftIcon: React.FC<{ gift: CatGiftId; className?: string }> = ({
  gift,
  className = 'w-6 h-6 shrink-0',
}) => {
  if (gift === 'golden_coal') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="4" y="5" width="12" height="10" fill="#3a2304" />
        <rect x="5" y="6" width="10" height="8" fill="#c98e14" />
        <rect x="6" y="6" width="6" height="4" fill="#ffd84d" />
        <rect x="7" y="7" width="3" height="2" fill="#fff8c4" />
        <rect x="10" y="10" width="4" height="3" fill="#ff9e1c" />
        <rect x="3" y="3" width="2" height="2" fill="#fff4a8" />
        <rect x="15" y="4" width="2" height="2" fill="#ffd84d" />
      </svg>
    );
  }
  if (gift === 'double_drop_charm') {
    return (
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
        <rect x="8" y="2" width="4" height="2" fill="#ffd84d" />
        <rect x="5" y="4" width="10" height="12" fill="#102742" />
        <rect x="6" y="5" width="8" height="10" fill="#2c8fe8" />
        <rect x="7" y="6" width="6" height="8" fill="#78e8ff" />
        <rect x="8" y="7" width="4" height="3" fill="#ffffff" />
        <rect x="9" y="11" width="2" height="2" fill="#ffd84d" />
        <rect x="3" y="7" width="2" height="2" fill="#78e8ff" />
        <rect x="15" y="10" width="2" height="2" fill="#78e8ff" />
      </svg>
    );
  }
  // goblin_lure
  return (
    <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true" className={className}>
      <rect x="8" y="2" width="4" height="2" fill="#b8763e" />
      <rect x="5" y="4" width="10" height="12" fill="#182e12" />
      <rect x="6" y="5" width="8" height="10" fill="#3a8c2c" />
      <rect x="3" y="7" width="3" height="2" fill="#62c449" />
      <rect x="14" y="7" width="3" height="2" fill="#62c449" />
      <rect x="7" y="7" width="2" height="2" fill="#ffe04c" />
      <rect x="11" y="7" width="2" height="2" fill="#ffe04c" />
      <rect x="7" y="11" width="6" height="2" fill="#9aff78" />
      <rect x="8" y="11" width="1" height="2" fill="#182e12" />
      <rect x="11" y="11" width="1" height="2" fill="#182e12" />
    </svg>
  );
};


