import React, { useState } from 'react';
import {
  BagStorage,
  ConsumableStock,
  isConsumableTool,
  StickToolKind,
} from '../fireplace/progression';
import { CrossedAxesIcon, ToolIcon, WroughtIronBasketIcon } from './PixelIcons';

interface ToolRackProps {
  availableTools: StickToolKind[];
  activeTool: StickToolKind;
  toolStock: ConsumableStock;
  sackStorage: BagStorage;
  isOpen: boolean;
  manuallyHidden: boolean;
  onToggleOpen: () => void;
  onSelectTool: (tool: StickToolKind) => void;
}

const TOOL_META: Record<StickToolKind, { label: string; action: string }> = {
  poker: { label: 'IRON POKER', action: 'POKE · SCRAPE · DRAG WOOD' },
  pointy_stick: { label: 'POINTY STICK', action: 'PICK UP DROPS (<20s) -> BAG' },
  marshmallow: { label: 'MARSHMALLOW', action: 'PULL BACK PERFECT -> YUM!' },
  monkey_hand: { label: 'MONKEY HAND', action: 'DRAG DECOR · BURN' },
  wiener: { label: 'LONG SAUSAGE', action: 'PULL BACK PERFECT -> YUM!' },
  smores: { label: "S'MORES", action: 'PULL BACK PERFECT -> YUM!' },
  chestnut: { label: 'CHESTNUT', action: 'PULL BACK PERFECT -> YUM!' },
  apple: { label: 'HEARTH APPLE', action: 'PULL BACK PERFECT -> YUM!' },
  bannock: { label: 'BANNOCK BREAD', action: 'PULL BACK PERFECT -> YUM!' },
  rat: { label: 'RAT ON STICK', action: 'PULL BACK PERFECT -> YUM!' },
  voodoo: { label: 'VOODOO DOLL', action: 'BURN -> VOODOO GHOST!' },
  one_ring: { label: 'THE ONE RING', action: 'BURN · DRAW HEAT (GOBLIN 1/10)' },
};

export const ToolRack: React.FC<ToolRackProps> = ({
  availableTools,
  activeTool,
  toolStock,
  sackStorage,
  isOpen,
  manuallyHidden,
  onToggleOpen,
  onSelectTool,
}) => {
  const [hoveredTool, setHoveredTool] = useState<StickToolKind | null>(null);
  const [basketHovered, setBasketHovered] = useState<boolean>(false);

  return (
    <aside
      aria-label="Wrought-Iron Fireplace Tool Rack"
      className={`fixed right-0 top-1/2 -translate-y-1/2 z-20 flex items-center transition-opacity duration-200 ${
        manuallyHidden && !isOpen ? 'opacity-45 hover:opacity-100 focus-within:opacity-100' : 'opacity-100'
      }`}
    >
      {/* Sliding wrought-iron tool rack carriage + rolled-up black wrought-iron fire tool basket handle */}
      <div
        className={`flex items-center transition-transform duration-200 ease-out will-change-transform ${
          isOpen ? 'translate-x-0' : 'translate-x-[calc(100%-46px)]'
        }`}
      >
        {/* Rolled-up Black Wrought-Iron Fire Tool Basket Handle (visible on far right edge when closed!) */}
        <div className="relative flex items-center">
          {basketHovered && (
            <div
              role="tooltip"
              className="pointer-events-none absolute right-full mr-2 top-1/2 -translate-y-1/2 wb-panel px-2.5 py-1.5 whitespace-nowrap z-30"
            >
              <div className="font-pixel text-[9px] text-[#ffd166] leading-tight">
                {isOpen ? 'CLOSE TOOL RACK' : 'OPEN TOOL BASKET'}
              </div>
              <div className="font-pixel-readout text-sm text-[#e0ccb9] leading-none mt-0.5">
                {isOpen ? 'ROLL INTO IRON BASKET' : 'SLIDE OUT WROUGHT-IRON RACK'}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleOpen}
            onMouseEnter={() => setBasketHovered(true)}
            onMouseLeave={() => setBasketHovered(false)}
            onFocus={() => setBasketHovered(true)}
            onBlur={() => setBasketHovered(false)}
            aria-expanded={isOpen}
            aria-label={isOpen ? 'Slide wrought-iron tool rack closed' : 'Slide wrought-iron tool rack open'}
            title={isOpen ? 'Slide Tool Rack Closed' : 'Open Fire Tool Basket'}
            className={`relative w-[46px] py-2.5 px-1.5 flex flex-col items-center justify-center gap-1 cursor-pointer bg-[#141016] border-t-2 border-l-2 border-b-2 border-t-[#5c4f5c] border-l-[#73564c] border-b-[#070508] shadow-[-4px_4px_0_rgba(0,0,0,0.75)] hover:bg-[#1f1922] focus-visible:outline-2 focus-visible:outline-[#ffd166] ${
              isOpen ? 'border-r-2 border-r-[#09060b]' : ''
            }`}
          >
            {/* Left firelight metallic edge */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-1 bottom-1 w-[2px] bg-[#e87e1e]/45"
            />
            <WroughtIronBasketIcon open={isOpen} />
            <span className="font-pixel text-[8px] leading-none text-[#d6beae]">
              {isOpen ? '>' : '<'}
            </span>
          </button>
        </div>

        {/* Forged Black Wrought-Iron Sliding Rack Body */}
        <div
          aria-hidden={!isOpen}
          className={`relative flex flex-col items-center bg-[#181218] border-t-2 border-l-2 border-b-2 border-t-[#695663] border-l-[#4f3f4a] border-b-[#070508] shadow-[0_0_0_2px_#0a060a,0_6px_0_rgba(0,0,0,0.72)] px-2 py-2.5 ${
            isOpen ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          {/* Top wrought-iron riveted rail bar */}
          <div
            aria-hidden="true"
            className="w-full h-2 mb-2 bg-[#2b232d] border-t border-b border-[#6e5b68] flex items-center justify-between px-1"
          >
            <span className="w-1 h-1 bg-[#8f7982]" />
            <span className="w-1 h-1 bg-[#8f7982]" />
          </div>

          {/* Hanging tool hooks */}
          <div className="flex flex-col items-center gap-1.5 max-h-[68vh] overflow-y-auto px-0.5">
            {availableTools.map((tool) => {
              const isActive = activeTool === tool;
              const isHovered = hoveredTool === tool;
              const meta = TOOL_META[tool];
              const consumable = isConsumableTool(tool);
              const totalCount = isConsumableTool(tool)
                ? (toolStock[tool] || 0) + (sackStorage[tool] || 0)
                : null;
              const fromBagOnly =
                isConsumableTool(tool) && (toolStock[tool] || 0) <= 0 && (sackStorage[tool] || 0) > 0;
              const depleted = consumable && totalCount === 0;

              return (
                <div key={tool} className="relative flex items-center">
                  {isHovered && isOpen && (
                    <div
                      role="tooltip"
                      className="pointer-events-none absolute right-full mr-3 top-1/2 -translate-y-1/2 wb-panel px-2.5 py-1.5 whitespace-nowrap z-30"
                    >
                      <div className="font-pixel text-[9px] text-[#ffd166] leading-tight">
                        {meta.label}
                        {consumable ? ` (${totalCount})` : ''}
                      </div>
                      <div className="font-pixel-readout text-sm text-[#e0ccb9] leading-none mt-0.5">
                        {fromBagOnly
                          ? 'IN BAG · CLICK TO PULL & EQUIP'
                          : meta.action}
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    tabIndex={isOpen ? 0 : -1}
                    disabled={depleted}
                    onClick={() => onSelectTool(tool)}
                    onMouseEnter={() => setHoveredTool(tool)}
                    onMouseLeave={() => setHoveredTool((prev) => (prev === tool ? null : prev))}
                    onFocus={() => setHoveredTool(tool)}
                    onBlur={() => setHoveredTool((prev) => (prev === tool ? null : prev))}
                    aria-pressed={isActive}
                    aria-label={`${meta.label}${consumable ? ` (${totalCount} available)` : ''}`}
                    title={
                      fromBagOnly
                        ? `${meta.label} — Click to pull from bag/stocking`
                        : `${meta.label} — ${meta.action}`
                    }
                    className={`relative w-11 h-11 flex items-center justify-center transition-transform duration-100 focus-visible:outline-2 focus-visible:outline-[#ffd166] ${
                      depleted
                        ? 'wb-btn-unavailable cursor-crossed-axes opacity-80'
                        : isActive
                        ? 'bg-[#e87e1e]/25 border-t-2 border-l-2 border-[#ffd166] border-r-2 border-b-2 border-r-[#592604] border-b-[#592604] -translate-x-0.5 cursor-pointer'
                        : 'bg-[#110b0f] border-t-2 border-l-2 border-[#080406] border-r-2 border-b-2 border-r-[#4f3c45] border-b-[#4f3c45] hover:bg-[#2a1d24] hover:border-t-[#7d626d] hover:border-l-[#7d626d] cursor-pointer'
                    }`}
                  >
                    {/* Wrought-iron hanging peg */}
                    <span
                      aria-hidden="true"
                      className={`absolute top-[2px] left-1/2 -translate-x-1/2 w-2 h-[2px] ${
                        isActive ? 'bg-[#ffd166]' : 'bg-[#63515c]'
                      }`}
                    />

                    {/* Active equipment notch */}
                    {isActive && !depleted && (
                      <span
                        aria-hidden="true"
                        className="absolute -left-[4px] top-1/2 -translate-y-1/2 w-1.5 h-2.5 bg-[#ffd166] border border-[#140904]"
                      />
                    )}

                    <div className={depleted ? 'opacity-35' : ''}>
                      <ToolIcon tool={tool} active={isActive} />
                    </div>

                    {depleted && (
                      <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <CrossedAxesIcon className="w-5 h-5" />
                      </span>
                    )}

                    {consumable && totalCount !== null && totalCount > 0 && (
                      <span className="pointer-events-none absolute bottom-0 right-0.5 font-pixel-readout text-xs leading-none text-[#ffd166] drop-shadow-[1px_1px_0_#000]">
                        {totalCount}
                      </span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Bottom forged iron cross-brace */}
          <div
            aria-hidden="true"
            className="w-full h-1.5 mt-2 bg-[#2b232d] border-t border-[#5c4a57]"
          />
        </div>
      </div>
    </aside>
  );
};
