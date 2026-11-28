import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useReducedMotion } from '../../hooks/useReducedMotion';

// ============================================================================
// 1. RevealOnScroll Component
// ============================================================================
export interface RevealOnScrollProps {
  children: React.ReactNode;
  direction?: 'up' | 'down' | 'left' | 'right' | 'scale' | 'none';
  delay?: number; // ms
  duration?: number; // ms
  threshold?: number;
  className?: string;
  distance?: number; // px
}

export const RevealOnScroll: React.FC<RevealOnScrollProps> = ({
  children,
  direction = 'up',
  delay = 0,
  duration = 500,
  threshold = 0.12,
  className = '',
  distance = 20,
}) => {
  const [isVisible, setIsVisible] = useState(false);
  const domRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const el = domRef.current;
    if (!el) return;

    if (!('IntersectionObserver' in window)) {
      setIsVisible(true);
      return;
    }

    // Check if element is already in initial viewport on mount
    const rect = el.getBoundingClientRect();
    if (rect.top < (window.innerHeight || document.documentElement.clientHeight) && rect.bottom > 0) {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          observer.unobserve(el);
        }
      },
      { threshold, rootMargin: '0px 0px -10px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold]);

  const getInitialTransform = () => {
    if (isVisible || prefersReducedMotion) return 'none';
    switch (direction) {
      case 'up':
        return `translateY(${distance}px)`;
      case 'down':
        return `translateY(-${distance}px)`;
      case 'left':
        return `translateX(${distance}px)`;
      case 'right':
        return `translateX(-${distance}px)`;
      case 'scale':
        return 'scale(0.96)';
      case 'none':
      default:
        return 'none';
    }
  };

  // Emil Kowalski & better-ui philosophy: Under reduced motion, keep opacity fade, drop transform and filter blur
  const transitionStyle = prefersReducedMotion
    ? `opacity ${Math.min(duration, 300)}ms ease-out ${delay}ms`
    : `opacity ${duration}ms cubic-bezier(0.23, 1, 0.32, 1) ${delay}ms, transform ${duration}ms cubic-bezier(0.23, 1, 0.32, 1) ${delay}ms, filter ${duration}ms cubic-bezier(0.23, 1, 0.32, 1) ${delay}ms`;

  return (
    <div
      ref={domRef}
      className={className}
      style={{
        opacity: isVisible ? 1 : 0,
        transform: getInitialTransform(),
        filter: isVisible || prefersReducedMotion ? 'blur(0px)' : 'blur(4px)',
        transition: transitionStyle,
      }}
    >
      {children}
    </div>
  );
};

// ============================================================================
// 2. AnimatedCounter Component
// ============================================================================
export interface AnimatedCounterProps {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  duration?: number; // ms
  className?: string;
}

export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  value,
  prefix = '',
  suffix = '',
  decimals = 0,
  duration = 1200,
  className = '',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [displayValue, setDisplayValue] = useState<number>(() => prefersReducedMotion ? value : 0);
  const [hasStarted, setHasStarted] = useState(false);
  const elementRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (prefersReducedMotion) {
      setDisplayValue(value);
      return;
    }

    const el = elementRef.current;
    if (!el) return;

    if (!('IntersectionObserver' in window)) {
      setHasStarted(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setHasStarted(true);
          observer.unobserve(el);
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [prefersReducedMotion, value]);

  useEffect(() => {
    if (prefersReducedMotion) {
      setDisplayValue(value);
      return;
    }
    if (!hasStarted) return;

    let startTimestamp: number | null = null;
    let animationFrameId: number;

    const easeOutExpo = (t: number): number => {
      return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
    };

    const step = (timestamp: number) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const elapsed = timestamp - startTimestamp;
      const progress = Math.min(elapsed / duration, 1);
      const easedProgress = easeOutExpo(progress);

      const current = easedProgress * value;
      setDisplayValue(current);

      if (progress < 1) {
        animationFrameId = requestAnimationFrame(step);
      } else {
        setDisplayValue(value);
      }
    };

    animationFrameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animationFrameId);
  }, [hasStarted, value, duration, prefersReducedMotion]);

  const formattedNumber = displayValue.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return (
    <span ref={elementRef} className={`fintech-num inline-block ${className}`}>
      {prefix}
      {formattedNumber}
      {suffix}
    </span>
  );
};

// ============================================================================
// 3. InteractiveTiltCard Component (3D Perspective + Dynamic Radial Spotlight)
// ============================================================================
export interface InteractiveTiltCardProps {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number; // degrees
  glowColor?: string;
  glowSize?: number; // px
  style?: React.CSSProperties;
  onClick?: () => void;
}

export const InteractiveTiltCard: React.FC<InteractiveTiltCardProps> = ({
  children,
  className = '',
  maxTilt = 4,
  glowColor = 'rgba(70, 49, 155, 0.12)',
  glowSize = 340,
  style = {},
  onClick,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0 });
  const [glowPos, setGlowPos] = useState({ x: -1000, y: -1000, opacity: 0 });
  const [isHovered, setIsHovered] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      // Gate motion: Never tilt if reduced motion is requested or coarse pointer
      if (prefersReducedMotion) return;
      const card = cardRef.current;
      if (!card) return;

      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const centerX = rect.width / 2;
      const centerY = rect.height / 2;

      const rotateX = -((y - centerY) / centerY) * maxTilt;
      const rotateY = ((x - centerX) / centerX) * maxTilt;

      setTilt({ rotateX, rotateY });
      setGlowPos({ x, y, opacity: 1 });
    },
    [maxTilt, prefersReducedMotion]
  );

  const handleMouseEnter = () => {
    setIsHovered(true);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    setTilt({ rotateX: 0, rotateY: 0 });
    setGlowPos((prev) => ({ ...prev, opacity: 0 }));
  };

  const transformStyle = prefersReducedMotion
    ? 'none'
    : `perspective(1000px) rotateX(${tilt.rotateX.toFixed(2)}deg) rotateY(${tilt.rotateY.toFixed(2)}deg)`;

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      className={`relative overflow-hidden ${className}`}
      style={{
        transform: transformStyle,
        transition: isHovered
          ? 'transform 0.1s ease-out, box-shadow 0.15s ease-out'
          : 'transform 0.3s cubic-bezier(0.23, 1, 0.32, 1), box-shadow 0.2s ease-out',
        transformStyle: 'preserve-3d',
        ...style,
      }}
    >
      {/* Dynamic Cursor Spotlight Radial Glow */}
      {!prefersReducedMotion && (
        <div
          className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-200"
          style={{
            opacity: glowPos.opacity,
            background: `radial-gradient(${glowSize}px circle at ${glowPos.x}px ${glowPos.y}px, ${glowColor}, transparent 70%)`,
          }}
        />
      )}
      {children}
    </div>
  );
};

// ============================================================================
// 4. InfiniteMarquee Component (Seamless Horizontal Ticker)
// ============================================================================
export interface InfiniteMarqueeProps {
  children: React.ReactNode;
  direction?: 'left' | 'right';
  speed?: number; // seconds for one full loop
  pauseOnHover?: boolean;
  className?: string;
}

export const InfiniteMarquee: React.FC<InfiniteMarqueeProps> = ({
  children,
  direction = 'left',
  speed = 32,
  pauseOnHover = true,
  className = '',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const animationName = direction === 'left' ? 'marquee' : 'marquee-reverse';

  if (prefersReducedMotion) {
    return (
      <div className={`relative flex w-full overflow-x-auto py-2 ${className}`}>
        <div className="flex shrink-0 min-w-full items-center justify-around gap-6">
          {children}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative flex w-full overflow-hidden ${
        pauseOnHover ? 'group' : ''
      } ${className}`}
    >
      {/* Gradient Mask Edges for Smooth Fade */}
      <div className="pointer-events-none absolute left-0 top-0 bottom-0 z-10 w-16 sm:w-28 bg-gradient-to-r from-white via-white/80 to-transparent dark:from-navy-950 dark:via-navy-950/80" />
      <div className="pointer-events-none absolute right-0 top-0 bottom-0 z-10 w-16 sm:w-28 bg-gradient-to-l from-white via-white/80 to-transparent dark:from-navy-950 dark:via-navy-950/80" />

      {/* Track 1 */}
      <div
        className={`flex shrink-0 min-w-full items-center justify-around gap-6 ${
          pauseOnHover ? 'group-hover:[animation-play-state:paused]' : ''
        }`}
        style={{
          animation: `${animationName} ${speed}s linear infinite`,
        }}
      >
        {children}
      </div>

      {/* Track 2 (Duplicate for Seamless Loop) */}
      <div
        aria-hidden="true"
        className={`flex shrink-0 min-w-full items-center justify-around gap-6 ${
          pauseOnHover ? 'group-hover:[animation-play-state:paused]' : ''
        }`}
        style={{
          animation: `${animationName} ${speed}s linear infinite`,
        }}
      >
        {children}
      </div>
    </div>
  );
};
