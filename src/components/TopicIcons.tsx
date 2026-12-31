import React from 'react';
import { PixelCatMascot } from './PixelStudyArt';

export interface TopicIconProps {
  className?: string;
}

/**
 * Helper to detect the AI-saved custom vocabulary topic card ("Tự lưu AI").
 */
export function isAiSavedTopic(topic: {
  key?: string;
  cd: string;
  topic: string;
}): boolean {
  const hay = `${topic.key ?? ''} ${topic.cd} ${topic.topic}`.toLowerCase();
  return (
    hay.includes('tự lưu') ||
    hay.includes('tu luu') ||
    hay.includes('gia sư ai') ||
    hay.includes('custom')
  );
}

/**
 * Extracts topic index 1..10 from cd label ("CĐ 1", "CD 10", etc.).
 */
export function extractTopicNumber(cd: string, topic = ''): number | null {
  const match = cd.match(/(\d{1,2})/);
  if (match) {
    const n = Number(match[1]);
    if (n >= 1 && n <= 10) return n;
  }
  const t = topic.toLowerCase();
  if (t.includes('môi trường') || t.includes('khí hậu')) return 1;
  if (t.includes('công nghệ') || t.includes('thuật toán')) return 2;
  if (t.includes('tài chính') || t.includes('kinh tế')) return 3;
  if (t.includes('giáo dục') || t.includes('nhận thức')) return 4;
  if (t.includes('truyền thông') || t.includes('tin tức')) return 5;
  if (t.includes('sức khỏe') || t.includes('tâm lý')) return 6;
  if (t.includes('nghề nghiệp') || t.includes('lao động')) return 7;
  if (t.includes('đô thị') || t.includes('giao thông')) return 8;
  if (t.includes('khoa học') || t.includes('sinh học')) return 9;
  if (t.includes('văn hóa') || t.includes('du lịch') || t.includes('ngoại giao')) return 10;
  return null;
}

/* CĐ 1: Small globe + green sprout + wind turbine */
function EnvironmentIcon({ className = '' }: TopicIconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      {/* Sparkles */}
      <path d="M12 14l1.1 2.4 2.4 1.1-2.4 1.1L12 21l-1.1-2.4-2.4-1.1 2.4-1.1L12 14z" fill="#E8B959" />
      <circle cx="48" cy="11" r="1.4" fill="#E8B959" />
      <circle cx="17" cy="9" r="1.1" fill="#7BAA64" />
      {/* Globe */}
      <circle cx="31" cy="34" r="15.5" fill="#90C7E0" stroke="#5A371E" strokeWidth="2" />
      <path
        d="M23 23c3 1.2 4.5 3.6 3.2 6.4-1 2.1-3.3 2.5-3.9 5.2-.5 2.4 1.5 5 4.2 5.4 2.3.4 4.1-1.3 5.2-3 1.2-2 .7-4.8 2.4-6.3 1.9-1.6 4.7-.5 6.8-2.2-1.8-5.1-6.5-8.9-12.2-9-2 0-4 .5-5.7 1.5z"
        fill="#89B96D"
        stroke="#5A371E"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M36 42.5c-1.8 1.5-2.6 3.6-2 6 3.6-.8 6.8-2.8 9-5.7-2.2-1.2-5-1.6-7-.3z"
        fill="#89B96D"
        stroke="#5A371E"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      {/* Highlight crescent */}
      <path d="M22.5 26.5A12 12 0 0 1 30 22" stroke="#DDF2FA" strokeWidth="1.8" strokeLinecap="round" opacity="0.85" />
      {/* Wind Turbine (right) */}
      <line x1="50" y1="29" x2="50" y2="54" stroke="#5A371E" strokeWidth="2.4" strokeLinecap="round" />
      <line x1="50" y1="29" x2="50" y2="54" stroke="#F8F1E2" strokeWidth="1.1" strokeLinecap="round" />
      <ellipse cx="50" cy="54.2" rx="4" ry="1.6" fill="#C9A87C" stroke="#5A371E" strokeWidth="1.4" />
      <g transform="translate(50 28)">
        <path d="M0 0 C-1.6 -5 -1.4 -10 0 -13 C1.4 -10 1.6 -5 0 0Z" fill="#FAF4E6" stroke="#5A371E" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M0 0 C-1.6 -5 -1.4 -10 0 -13 C1.4 -10 1.6 -5 0 0Z" transform="rotate(120)" fill="#FAF4E6" stroke="#5A371E" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M0 0 C-1.6 -5 -1.4 -10 0 -13 C1.4 -10 1.6 -5 0 0Z" transform="rotate(240)" fill="#FAF4E6" stroke="#5A371E" strokeWidth="1.5" strokeLinejoin="round" />
        <circle cx="0" cy="0" r="2.2" fill="#E8B959" stroke="#5A371E" strokeWidth="1.4" />
      </g>
      {/* Mound & Sprout (left foreground) */}
      <path d="M7.5 54C9 49.5 14 47.5 19.5 47.5C25 47.5 29.5 49.5 31 54H7.5Z" fill="#8C623D" stroke="#5A371E" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M19.5 48.5C19.5 41 19 37 19.5 31.5" stroke="#4D7739" strokeWidth="2.3" strokeLinecap="round" />
      <path
        d="M19.2 38C14 37.8 9.8 34.4 9.5 28.5C14.8 28.4 18.8 31.6 19.2 38Z"
        fill="#8FC266"
        stroke="#4F311B"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M19.6 34C24.5 33.8 28.2 30.8 28.8 25.5C23.8 25.4 20.1 28.4 19.6 34Z"
        fill="#6FAA53"
        stroke="#4F311B"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M12.5 31.5L17.8 36.2" stroke="#4D7739" strokeWidth="1" strokeLinecap="round" />
      <path d="M25.8 28.2L21.2 32.2" stroke="#3E622C" strokeWidth="1" strokeLinecap="round" />
    </svg>
  );
}

/* CĐ 2: Friendly amber retro robot + glowing microchip */
function TechAiIcon({ className = '' }: TopicIconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      {/* Sparkles */}
      <circle cx="11" cy="18" r="1.4" fill="#E8A849" />
      <path d="M51 10l1 2.2 2.2 1-2.2 1-1 2.2-1-2.2-2.2-1 2.2-1 1-2.2z" fill="#F0C156" />
      {/* Glowing Microchip (right) */}
      <g transform="translate(45 31)">
        <circle cx="6" cy="6" r="10.5" fill="#FBE4A0" opacity="0.55" />
        {/* Pins */}
        <path d="M2 -2.5V0M6 -2.5V0M10 -2.5V0M2 12V14.5M6 12V14.5M10 12V14.5M-2.5 2H0M-2.5 6H0M-2.5 10H0M12 2H14.5M12 6H14.5M12 10H14.5" stroke="#6E4420" strokeWidth="1.6" strokeLinecap="round" />
        <rect x="0" y="0" width="12" height="12" rx="2.5" fill="#F7C95B" stroke="#5A371E" strokeWidth="1.7" />
        <rect x="3" y="3" width="6" height="6" rx="1.2" fill="#FFF3C9" stroke="#C57B22" strokeWidth="1.1" />
      </g>
      {/* Antenna */}
      <line x1="26.5" y1="15" x2="26.5" y2="10" stroke="#5A371E" strokeWidth="2.1" strokeLinecap="round" />
      <circle cx="26.5" cy="9" r="3" fill="#F0B14A" stroke="#5A371E" strokeWidth="1.7" />
      {/* Ears */}
      <rect x="10.5" y="21" width="4" height="7" rx="1.8" fill="#D58D42" stroke="#5A371E" strokeWidth="1.6" />
      <rect x="38.5" y="21" width="4" height="7" rx="1.8" fill="#D58D42" stroke="#5A371E" strokeWidth="1.6" />
      {/* Head */}
      <rect x="14" y="14.5" width="25" height="18" rx="6" fill="#E8A95A" stroke="#5A371E" strokeWidth="2" />
      <rect x="17.5" y="18" width="18" height="10" rx="3.2" fill="#3D2618" stroke="#5A371E" strokeWidth="1.4" />
      {/* Happy glowing eyes */}
      <circle cx="22.5" cy="23" r="2.1" fill="#FFE08A" />
      <circle cx="30.5" cy="23" r="2.1" fill="#FFE08A" />
      <path d="M24 25.5c1.5 1.3 3.5 1.3 5 0" stroke="#FFE08A" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M18 16.5H34" stroke="#FCE2B4" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
      {/* Neck */}
      <rect x="23" y="32.5" width="7" height="3.5" fill="#B57435" stroke="#5A371E" strokeWidth="1.5" />
      {/* Arms */}
      <path d="M15.5 39C11 40 9.5 43.5 10.5 47.5" stroke="#5A371E" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="10.5" cy="48.5" r="2.3" fill="#E8A95A" stroke="#5A371E" strokeWidth="1.6" />
      <path d="M37.5 39C40.5 39.5 42.5 38 44 36.5" stroke="#5A371E" strokeWidth="2.2" strokeLinecap="round" />
      {/* Body */}
      <rect x="15.5" y="35.5" width="22" height="15" rx="4.5" fill="#DF9949" stroke="#5A371E" strokeWidth="2" />
      <rect x="20" y="39.5" width="13" height="7" rx="2" fill="#FBF0D6" stroke="#5A371E" strokeWidth="1.4" />
      <circle cx="23.5" cy="43" r="1.4" fill="#D96B3D" />
      <circle cx="26.5" cy="43" r="1.4" fill="#E8B243" />
      <circle cx="29.5" cy="43" r="1.4" fill="#6BA158" />
      {/* Legs */}
      <rect x="19" y="50.5" width="5.5" height="6" rx="2" fill="#C47C36" stroke="#5A371E" strokeWidth="1.7" />
      <rect x="28.5" y="50.5" width="5.5" height="6" rx="2" fill="#C47C36" stroke="#5A371E" strokeWidth="1.7" />
    </svg>
  );
}

/* CĐ 3: Warm terracotta piggy bank + falling gold coins */
function FinanceIcon({ className = '' }: TopicIconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      {/* Motion sparkles & dashed drop line */}
      <circle cx="48" cy="14" r="1.4" fill="#E8B243" />
      <path d="M12 19l.9 2 2 .9-2 .9-.9 2-.9-2-2-.9 2-.9.9-2z" fill="#E8B243" />
      <path d="M31 15v5M35.5 19l-1 3" stroke="#C98A32" strokeWidth="1.2" strokeLinecap="round" strokeDasharray="2 2" opacity="0.7" />
      {/* Upper gold coin */}
      <circle cx="27" cy="12" r="5.5" fill="#F6C853" stroke="#5A371E" strokeWidth="1.8" />
      <circle cx="27" cy="12" r="3.4" stroke="#B6781E" strokeWidth="1.1" />
      <path d="M27 10v4" stroke="#9B6314" strokeWidth="1.2" strokeLinecap="round" />
      {/* Lower falling coin */}
      <ellipse cx="35.5" cy="24.5" rx="4.4" ry="5" transform="rotate(-14 35.5 24.5)" fill="#F9D56D" stroke="#5A371E" strokeWidth="1.7" />
      <ellipse cx="35.5" cy="24.5" rx="2.4" ry="2.9" transform="rotate(-14 35.5 24.5)" stroke="#B6781E" strokeWidth="1" />
      {/* Ground shadow */}
      <ellipse cx="33" cy="54" rx="19" ry="2.6" fill="#D5B991" opacity="0.7" />
      {/* Curly tail */}
      <path d="M48 37c3.5-.5 5.2-2.5 4.2-4.6-.8-1.6-2.9-1.2-2.8.6.1 1.6 2.8 2.2 4.6 1" stroke="#5A371E" strokeWidth="1.9" strokeLinecap="round" fill="none" />
      {/* Back legs */}
      <rect x="21" y="46.5" width="5.5" height="6.5" rx="2" fill="#C97E67" stroke="#5A371E" strokeWidth="1.8" />
      <rect x="39" y="46.5" width="5.5" height="6.5" rx="2" fill="#C97E67" stroke="#5A371E" strokeWidth="1.8" />
      {/* Back ear */}
      <path d="M21 26L18 20.5L25.5 23Z" fill="#D58B73" stroke="#5A371E" strokeWidth="1.8" strokeLinejoin="round" />
      {/* Body */}
      <ellipse cx="33" cy="38" rx="17" ry="13.5" fill="#E6A188" stroke="#5A371E" strokeWidth="2.1" />
      <path d="M22 30.5C25.5 27.5 31 26.8 36 27.6" stroke="#F8D2C2" strokeWidth="2.2" strokeLinecap="round" opacity="0.85" />
      {/* Coin slot */}
      <path d="M29.5 27.5h7" stroke="#4D2A15" strokeWidth="2.6" strokeLinecap="round" />
      {/* Front ear */}
      <path d="M26 27.5L25 21L31.5 24.5Z" fill="#E6A188" stroke="#5A371E" strokeWidth="1.8" strokeLinejoin="round" />
      {/* Snout */}
      <ellipse cx="16.5" cy="38.5" rx="4.6" ry="5.6" fill="#EEB29B" stroke="#5A371E" strokeWidth="2" />
      <ellipse cx="15.3" cy="37.2" rx="1" ry="1.5" fill="#5A371E" />
      <ellipse cx="18" cy="37.2" rx="1" ry="1.5" fill="#5A371E" />
      {/* Eye & cheek */}
      <circle cx="24" cy="34.5" r="1.9" fill="#462815" />
      <circle cx="24.6" cy="33.9" r="0.6" fill="#FFF6E5" />
      <ellipse cx="26" cy="39.5" rx="2.6" ry="1.5" fill="#D97C6C" opacity="0.55" />
      {/* Front legs */}
      <rect x="24" y="47.5" width="5.5" height="6" rx="2" fill="#E6A188" stroke="#5A371E" strokeWidth="1.8" />
      <rect x="36" y="47.5" width="5.5" height="6" rx="2" fill="#E6A188" stroke="#5A371E" strokeWidth="1.8" />
    </svg>
  );
}

/* CĐ 4: Open book + glowing idea lightbulb */
function EducationIcon({ className = '' }: TopicIconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      {/* Warm glow rays */}
      <circle cx="32" cy="21" r="14" fill="#FDE6A2" opacity="0.5" />
      <path d="M32 5v4M17 11l2.8 2.8M47 11l-2.8 2.8M12 22h4M48 22h4" stroke="#DDA035" strokeWidth="2" strokeLinecap="round" />
      {/* Lightbulb */}
      <path
        d="M23.5 22c0-5 3.8-8.8 8.5-8.8s8.5 3.8 8.5 8.8c0 3.3-1.8 5.6-3.4 7.3-.9 1-1.3 2-1.4 3.2h-7.4c-.1-1.2-.5-2.2-1.4-3.2-1.6-1.7-3.4-4-3.4-7.3z"
        fill="#FCE085"
        stroke="#5A371E"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M27.5 18.5a6 6 0 0 1 4-2.5" stroke="#FFF9E0" strokeWidth="1.9" strokeLinecap="round" />
      {/* Filament */}
      <path d="M29.5 32.5v-5.5c0-1.4 1.1-2.5 2.5-2.5s2.5 1.1 2.5 2.5v5.5" stroke="#C57B20" strokeWidth="1.4" strokeLinecap="round" />
      {/* Bulb base */}
      <rect x="27.8" y="32.5" width="8.4" height="5" rx="1.6" fill="#C4B69F" stroke="#5A371E" strokeWidth="1.7" />
      <path d="M28.5 35h7" stroke="#5A371E" strokeWidth="1.3" />
      {/* Open Book Cover */}
      <path
        d="M9 36.5L32 42L55 36.5L56 52.5L32 57.5L8 52.5L9 36.5Z"
        fill="#A46D42"
        stroke="#5A371E"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Left Pages */}
      <path
        d="M11 33.5C18 33.2 25.5 34.8 32 39.2V54C25.2 49.8 17.8 48.6 11 49V33.5Z"
        fill="#FBF2DE"
        stroke="#5A371E"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Right Pages */}
      <path
        d="M53 33.5C46 33.2 38.5 34.8 32 39.2V54C38.8 49.8 46.2 48.6 53 49V33.5Z"
        fill="#F5E7C9"
        stroke="#5A371E"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Page Lines */}
      <path d="M15.5 38.5c4.2.2 8.2 1.2 12 3M15.5 42.5c4.2.2 8.2 1.2 12 3M15.5 46.5c4 .2 7.5 1 11 2.5" stroke="#B6946B" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M48.5 38.5c-4.2.2-8.2 1.2-12 3M48.5 42.5c-4.2.2-8.2 1.2-12 3M48.5 46.5c-4 .2-7.5 1-11 2.5" stroke="#B6946B" strokeWidth="1.2" strokeLinecap="round" />
      {/* Center Spine Ribbon */}
      <path d="M32 39.2V55.5" stroke="#5A371E" strokeWidth="1.8" />
    </svg>
  );
}

/* CĐ 5: Vintage megaphone + speech bubbles */
function MediaIcon({ className = '' }: TopicIconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      {/* Big Speech Bubble */}
      <path
        d="M35 12h15.5a5 5 0 0 1 5 5v9.5a5 5 0 0 1-5 5H43l-4.5 4v-4H35a5 5 0 0 1-5-5V17a5 5 0 0 1 5-5z"
        fill="#FAF1DC"
        stroke="#5A371E"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M35 18.5h15M35 22.5h12M35 26.5h8" stroke="#9C7A54" strokeWidth="1.7" strokeLinecap="round" />
      {/* Small Speech Bubble */}
      <path
        d="M44 37.5h9a4 4 0 0 1 4 4v5.5a4 4 0 0 1-4 4h-2l2 3.5-4.5-3.5H44a4 4 0 0 1-4-4v-5.5a4 4 0 0 1 4-4z"
        fill="#F4D7A2"
        stroke="#5A371E"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <circle cx="45.5" cy="44.5" r="1.2" fill="#5A371E" />
      <circle cx="49" cy="44.5" r="1.2" fill="#5A371E" />
      <circle cx="52.5" cy="44.5" r="1.2" fill="#5A371E" />
      {/* Megaphone handle */}
      <path d="M16 40l-2.5 11.5c-.4 1.6.7 3 2.3 3h2.2c1.4 0 2.5-1 2.7-2.4L22 41" fill="#C48349" stroke="#5A371E" strokeWidth="1.9" strokeLinejoin="round" />
      {/* Megaphone body */}
      <g transform="rotate(-18 22 36)">
        <path
          d="M11 31.5L32 23.5V48.5L11 40.5V31.5Z"
          fill="#E5A256"
          stroke="#5A371E"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <path d="M15 30L30 24.5V29L15 33Z" fill="#FAD79C" opacity="0.6" />
        {/* End cap */}
        <rect x="8.5" y="31.5" width="4.5" height="9" rx="2" fill="#9E6230" stroke="#5A371E" strokeWidth="1.8" />
        {/* Front bell ellipse */}
        <ellipse cx="32.5" cy="36" rx="4" ry="12.5" fill="#F2E2C2" stroke="#5A371E" strokeWidth="2" />
        <ellipse cx="32.8" cy="36" rx="1.6" ry="5" fill="#8C5324" />
      </g>
      {/* Sound rays */}
      <path d="M36 28l4-2M38.5 34.5l4.5-.2M37 41l3.5 1.8" stroke="#D97C28" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

/* CĐ 6: Warm terracotta heart + crescent moon + green leaf sprig */
function HealthIcon({ className = '' }: TopicIconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      {/* Sparkles */}
      <path d="M14 14l1 2.2 2.2 1-2.2 1-1 2.2-1-2.2-2.2-1 2.2-1 1-2.2z" fill="#E8B959" />
      <circle cx="51" cy="28" r="1.4" fill="#E8B959" />
      <circle cx="11" cy="27" r="1.1" fill="#8AB66D" />
      {/* Crescent Moon (top right) */}
      <path
        d="M44 10a9.5 9.5 0 1 0 9.5 13 8 8 0 1 1-9.5-13z"
        fill="#F6D572"
        stroke="#5A371E"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Left leaf sprig */}
      <path d="M22 49C14 45 9.5 38 9 29" stroke="#5A7E3C" strokeWidth="1.8" strokeLinecap="round" />
      <ellipse cx="11.5" cy="34" rx="4.6" ry="2.5" transform="rotate(-38 11.5 34)" fill="#8FC26C" stroke="#4D311A" strokeWidth="1.4" />
      <ellipse cx="14.5" cy="40.5" rx="4.8" ry="2.5" transform="rotate(-18 14.5 40.5)" fill="#78AC58" stroke="#4D311A" strokeWidth="1.4" />
      <ellipse cx="19" cy="46.5" rx="4.5" ry="2.3" transform="rotate(-2 19 46.5)" fill="#8FC26C" stroke="#4D311A" strokeWidth="1.4" />
      {/* Right leaf sprig */}
      <path d="M40 49C47.5 45 52 38.5 52.5 31" stroke="#5A7E3C" strokeWidth="1.8" strokeLinecap="round" />
      <ellipse cx="50" cy="36" rx="4.5" ry="2.4" transform="rotate(38 50 36)" fill="#8FC26C" stroke="#4D311A" strokeWidth="1.4" />
      <ellipse cx="47" cy="42.5" rx="4.6" ry="2.4" transform="rotate(18 47 42.5)" fill="#78AC58" stroke="#4D311A" strokeWidth="1.4" />
      {/* Cozy Warm Heart */}
      <path
        d="M31.5 50.5C29.5 49 16 39.2 16 28.8C16 22.8 20.6 18.8 25.8 18.8C28.8 18.8 30.8 20.3 31.5 22C32.2 20.3 34.2 18.8 37.2 18.8C42.4 18.8 47 22.8 47 28.8C47 39.2 33.5 49 31.5 50.5Z"
        fill="#EA9A73"
        stroke="#5A371E"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <path d="M21 26.5c0-2.8 2-4.7 4.4-4.7" stroke="#FCDCC8" strokeWidth="2.1" strokeLinecap="round" />
      {/* Peaceful smiling face */}
      <path d="M25.5 31c.8 1 2 1 2.8 0M34.7 31c.8 1 2 1 2.8 0" stroke="#4B2B17" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M29.4 35.5c1.3 1.2 2.9 1.2 4.2 0" stroke="#4B2B17" strokeWidth="1.6" strokeLinecap="round" />
      <ellipse cx="23.5" cy="34.2" rx="2.1" ry="1.2" fill="#D46F55" opacity="0.45" />
      <ellipse cx="39.5" cy="34.2" rx="2.1" ry="1.2" fill="#D46F55" opacity="0.45" />
    </svg>
  );
}

/* CĐ 7: Vintage leather briefcase + desk clock + inkwell & quill */
function CareerIcon({ className = '' }: TopicIconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      {/* Paper sheet peeking behind briefcase */}
      <path d="M31 12L49 9L52.5 33L34.5 36L31 12Z" fill="#FAF2DF" stroke="#5A371E" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M36 16.5l10-1.5M36.8 21.5l10-1.5M37.5 26.5l7.5-1.1" stroke="#B69368" strokeWidth="1.2" strokeLinecap="round" />
      {/* Briefcase Handle */}
      <path d="M22 21v-3a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3" stroke="#5A371E" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M22 21v-3a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3" stroke="#BA7C45" strokeWidth="1.2" strokeLinecap="round" />
      {/* Briefcase Body */}
      <rect x="13" y="21" width="32" height="23" rx="4" fill="#BA7B44" stroke="#5A371E" strokeWidth="2" />
      {/* Flap */}
      <path d="M13 25a4 4 0 0 1 4-4h24a4 4 0 0 1 4 4v5.5c0 2-1.6 3.5-3.5 3.5h-25c-1.9 0-3.5-1.5-3.5-3.5V25z" fill="#D29255" stroke="#5A371E" strokeWidth="1.9" />
      {/* Clasp */}
      <rect x="26.5" y="30.5" width="5" height="6" rx="1.2" fill="#F2C86A" stroke="#5A371E" strokeWidth="1.6" />
      <path d="M17.5 24.5H40.5" stroke="#EBB982" strokeWidth="1.3" strokeLinecap="round" opacity="0.65" />
      {/* Small Alarm Desk Clock (left foreground) */}
      <circle cx="15.5" cy="41.5" r="2.2" fill="#E3A84B" stroke="#5A371E" strokeWidth="1.5" />
      <circle cx="24.5" cy="41.5" r="2.2" fill="#E3A84B" stroke="#5A371E" strokeWidth="1.5" />
      <path d="M15.5 53.5l-1.5 2.5M24.5 53.5l1.5 2.5" stroke="#5A371E" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="20" cy="48.5" r="7.5" fill="#E6AE54" stroke="#5A371E" strokeWidth="1.9" />
      <circle cx="20" cy="48.5" r="5.3" fill="#FBF2DE" stroke="#5A371E" strokeWidth="1.2" />
      <path d="M20 48.5V45.3M20 48.5L22.5 49.8" stroke="#5A371E" strokeWidth="1.5" strokeLinecap="round" />
      {/* Quill Feather & Inkwell (right foreground) */}
      <path d="M46 47.5C47.5 39 51 32 55 27.5C55.5 34 52.5 41.5 47.5 46.5" fill="#DCE4D2" stroke="#5A371E" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M45.2 49L53.2 31.5" stroke="#5A371E" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M40.5 48.5h8l1.2 6.8a1.5 1.5 0 0 1-1.5 1.7h-7.4a1.5 1.5 0 0 1-1.5-1.7l1.2-6.8z" fill="#525663" stroke="#5A371E" strokeWidth="1.8" strokeLinejoin="round" />
      <rect x="41.5" y="45.8" width="6" height="3" rx="1" fill="#7D808E" stroke="#5A371E" strokeWidth="1.5" />
    </svg>
  );
}

/* CĐ 8: Cozy old townhouses + little tram/bus + trees */
function UrbanIcon({ className = '' }: TopicIconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      {/* Road / sidewalk */}
      <path d="M6 52h52" stroke="#5A371E" strokeWidth="2" strokeLinecap="round" />
      <path d="M6 52h52v4a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-4z" fill="#D4C2A6" />
      {/* Left Tall Townhouse */}
      <rect x="8" y="21" width="15" height="31" rx="1.5" fill="#EAD7B8" stroke="#5A371E" strokeWidth="1.8" />
      <path d="M6.5 21.5L15.5 13L24.5 21.5Z" fill="#BE7348" stroke="#5A371E" strokeWidth="1.8" strokeLinejoin="round" />
      <g fill="#F8D280" stroke="#5A371E" strokeWidth="1.2">
        <rect x="11" y="25" width="3.5" height="4.5" rx="0.6" />
        <rect x="16.5" y="25" width="3.5" height="4.5" rx="0.6" />
        <rect x="11" y="33" width="3.5" height="4.5" rx="0.6" />
        <rect x="16.5" y="33" width="3.5" height="4.5" rx="0.6" />
        <rect x="11" y="41" width="3.5" height="4.5" rx="0.6" />
        <rect x="16.5" y="41" width="3.5" height="4.5" rx="0.6" />
      </g>
      {/* Middle Cozy House */}
      <rect x="23" y="27" width="17" height="25" fill="#F2E2C6" stroke="#5A371E" strokeWidth="1.8" />
      <path d="M21.5 27.5L31.5 18L41.5 27.5Z" fill="#CC844E" stroke="#5A371E" strokeWidth="1.8" strokeLinejoin="round" />
      <rect x="27" y="30" width="4" height="4.5" rx="0.6" fill="#F8D280" stroke="#5A371E" strokeWidth="1.2" />
      <rect x="33.5" y="30" width="4" height="4.5" rx="0.6" fill="#F8D280" stroke="#5A371E" strokeWidth="1.2" />
      {/* Right Townhouse */}
      <rect x="40" y="24" width="13" height="28" rx="1" fill="#E3CEAE" stroke="#5A371E" strokeWidth="1.8" />
      <path d="M38.5 24.5L46.5 17L54.5 24.5Z" fill="#B66B41" stroke="#5A371E" strokeWidth="1.8" strokeLinejoin="round" />
      <rect x="43" y="28" width="3.5" height="4.5" rx="0.6" fill="#F8D280" stroke="#5A371E" strokeWidth="1.2" />
      <rect x="47.5" y="28" width="3.5" height="4.5" rx="0.6" fill="#F8D280" stroke="#5A371E" strokeWidth="1.2" />
      {/* Little Tree */}
      <line x1="55.5" y1="43" x2="55.5" y2="52" stroke="#5A371E" strokeWidth="2.1" strokeLinecap="round" />
      <circle cx="55.5" cy="39" r="5.5" fill="#82B060" stroke="#4F311B" strokeWidth="1.7" />
      <circle cx="54" cy="37.5" r="2" fill="#A6CE7D" opacity="0.7" />
      {/* Cute Vintage Tram / Mini Bus */}
      <rect x="24" y="40.5" width="23" height="10.5" rx="3" fill="#E9AE55" stroke="#5A371E" strokeWidth="1.9" />
      <rect x="24" y="46.2" width="23" height="4.8" rx="1.5" fill="#CF8634" stroke="#5A371E" strokeWidth="1.3" />
      <rect x="26.5" y="42.5" width="4" height="3.2" rx="0.8" fill="#B9DDE8" stroke="#5A371E" strokeWidth="1" />
      <rect x="32" y="42.5" width="4" height="3.2" rx="0.8" fill="#B9DDE8" stroke="#5A371E" strokeWidth="1" />
      <rect x="37.5" y="42.5" width="7" height="3.2" rx="0.8" fill="#B9DDE8" stroke="#5A371E" strokeWidth="1" />
      <circle cx="29.5" cy="51.5" r="2.6" fill="#4B2F1D" stroke="#F8EED8" strokeWidth="1" />
      <circle cx="42" cy="51.5" r="2.6" fill="#4B2F1D" stroke="#F8EED8" strokeWidth="1" />
      <circle cx="45.8" cy="48.2" r="1.1" fill="#FFF3BA" />
    </svg>
  );
}

/* CĐ 9: Brass vintage microscope + DNA double helix + beaker */
function ScienceIcon({ className = '' }: TopicIconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      {/* Sparkles */}
      <path d="M51 12l1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2z" fill="#E8B959" />
      <circle cx="28" cy="11" r="1.2" fill="#E8B959" />
      {/* DNA double helix (left) */}
      <g transform="rotate(-14 14 25)">
        <path d="M10 12C18 16 18 22 10 26C18 30 18 36 10 40" stroke="#A66B36" strokeWidth="2.1" strokeLinecap="round" fill="none" />
        <path d="M18 12C10 16 10 22 18 26C10 30 10 36 18 40" stroke="#D99848" strokeWidth="2.1" strokeLinecap="round" fill="none" />
        <path d="M11.5 16h5M11.5 22h5M11.5 30h5M11.5 36h5" stroke="#5A371E" strokeWidth="1.4" strokeLinecap="round" />
      </g>
      {/* Brass Microscope */}
      {/* Base */}
      <rect x="20" y="49" width="24" height="5.5" rx="2.5" fill="#C4883E" stroke="#5A371E" strokeWidth="1.9" />
      {/* Curved Arm */}
      <path d="M36 49C43 44 43.5 31 37 25.5" stroke="#5A371E" strokeWidth="5.4" strokeLinecap="round" fill="none" />
      <path d="M36 49C43 44 43.5 31 37 25.5" stroke="#D69C4C" strokeWidth="2.8" strokeLinecap="round" fill="none" />
      {/* Stage */}
      <rect x="23" y="38.5" width="14" height="3" rx="1.2" fill="#7D5432" stroke="#5A371E" strokeWidth="1.6" />
      {/* Tube */}
      <g transform="rotate(-24 33 25)">
        <rect x="30" y="13.5" width="7" height="22" rx="2" fill="#E3AD54" stroke="#5A371E" strokeWidth="1.9" />
        <rect x="29" y="10.5" width="9" height="4.5" rx="1.5" fill="#B67B33" stroke="#5A371E" strokeWidth="1.7" />
        <rect x="31" y="35.5" width="5" height="3.5" rx="1" fill="#8C5926" stroke="#5A371E" strokeWidth="1.5" />
      </g>
      {/* Focus knob */}
      <circle cx="40.5" cy="36.5" r="3.4" fill="#F0C66B" stroke="#5A371E" strokeWidth="1.7" />
      {/* Flask / Beaker (right foreground) */}
      <path d="M47 34v6.5l-4.5 9a2.5 2.5 0 0 0 2.2 3.6h9.6a2.5 2.5 0 0 0 2.2-3.6L52 40.5V34" fill="#FBF2DE" stroke="#5A371E" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M44.2 46l-1.5 3.2a2.2 2.2 0 0 0 2 3.1h9.6a2.2 2.2 0 0 0 2-3.1l-1.5-3.2z" fill="#F0B751" stroke="#5A371E" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M45.5 34h8" stroke="#5A371E" strokeWidth="2.1" strokeLinecap="round" />
      <circle cx="48.5" cy="48.8" r="1.1" fill="#FFF7D8" />
    </svg>
  );
}

/* CĐ 10: Vintage leather suitcase + brass compass + small globe */
function CultureTravelIcon({ className = '' }: TopicIconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      {/* Sparkles */}
      <path d="M51 11l1 2.2 2.2 1-2.2 1-1 2.2-1-2.2-2.2-1 2.2-1 1-2.2z" fill="#E8B959" />
      {/* Suitcase Handle */}
      <path d="M23 19.5V16a3 3 0 0 1 3-3h9a3 3 0 0 1 3 3v3.5" stroke="#5A371E" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M23 19.5V16a3 3 0 0 1 3-3h9a3 3 0 0 1 3 3v3.5" stroke="#BA7C45" strokeWidth="1.2" strokeLinecap="round" />
      {/* Leather Suitcase */}
      <rect x="12" y="19.5" width="37" height="27" rx="4.5" fill="#B97B48" stroke="#5A371E" strokeWidth="2" />
      {/* Vertical leather straps */}
      <rect x="19" y="19.5" width="4" height="27" fill="#8C542B" stroke="#5A371E" strokeWidth="1.4" />
      <rect x="38" y="19.5" width="4" height="27" fill="#8C542B" stroke="#5A371E" strokeWidth="1.4" />
      <rect x="18.3" y="31" width="5.4" height="4" rx="1" fill="#F2C86A" stroke="#5A371E" strokeWidth="1.3" />
      <rect x="37.3" y="31" width="5.4" height="4" rx="1" fill="#F2C86A" stroke="#5A371E" strokeWidth="1.3" />
      {/* Travel Stickers */}
      <rect x="26" y="24" width="9" height="6.5" rx="1.2" transform="rotate(-8 26 24)" fill="#FBF0D6" stroke="#5A371E" strokeWidth="1.2" />
      <path d="M27.5 27.5l6-.8" stroke="#D17448" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="31.5" cy="37.5" r="4" fill="#9BC995" stroke="#5A371E" strokeWidth="1.2" />
      {/* Corner guards */}
      <path d="M12 24a4.5 4.5 0 0 1 4.5-4.5H18V24h-6zM49 24a4.5 4.5 0 0 0-4.5-4.5H43V24h6z" fill="#7D4924" opacity="0.55" />
      {/* Small Globe (right foreground) */}
      <path d="M41 53.5h11M46.5 50.5v3" stroke="#5A371E" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="46.5" cy="41.5" r="9" fill="#94C7DC" stroke="#5A371E" strokeWidth="1.8" />
      <path d="M41.5 36.5c2 .5 3.5 2 2.8 4.2-.6 1.8-2.2 2.4-1.5 4.5.6 1.8 2.8 2.8 4.5 2.1 1.4-.6 1.8-2.4 3.4-2.8 1.5-.4 2.8.5 3.8-.5-1-4.8-5.2-8.2-10-8.2-1 0-2 .2-3 .7z" fill="#89BA6C" stroke="#5A371E" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M39.5 47.5A10.5 10.5 0 0 0 53 35" stroke="#C4883E" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      {/* Brass Compass (left foreground) */}
      <circle cx="17.5" cy="45.5" r="9" fill="#E6AE52" stroke="#5A371E" strokeWidth="1.9" />
      <circle cx="17.5" cy="45.5" r="6.4" fill="#FBF2DE" stroke="#5A371E" strokeWidth="1.2" />
      <path d="M17.5 40.5l2 5-2 5-2-5 2-5z" fill="#C9593B" stroke="#5A371E" strokeWidth="0.9" strokeLinejoin="round" />
      <path d="M17.5 45.5l2 0-2 5-2-5 2 0z" fill="#5A371E" />
      <circle cx="17.5" cy="45.5" r="1.2" fill="#F2C86A" />
    </svg>
  );
}

/* Tự lưu AI: Cozy cream-caramel cat mascot with round glasses, brown headphones & AI sparkles */
function AiCatMascotIcon({ className = '' }: TopicIconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      {/* Golden AI Sparkles */}
      <path d="M11 13l1.2 2.6 2.6 1.2-2.6 1.2L11 20.6l-1.2-2.6-2.6-1.2 2.6-1.2L11 13z" fill="#F5BA3D" />
      <path d="M53 12l1.2 2.8 2.8 1.2-2.8 1.2L53 20l-1.2-2.8-2.8-1.2 2.8-1.2L53 12z" fill="#F5BA3D" />
      <circle cx="52" cy="24" r="1.4" fill="#F7C95B" />
      <circle cx="12" cy="26" r="1.2" fill="#F7C95B" />

      {/* Over-ear Headphone Band */}
      <path
        d="M14 31C14 19.5 22 11.5 32 11.5C42 11.5 50 19.5 50 31"
        stroke="#5A371E"
        strokeWidth="5.2"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M14 31C14 19.5 22 11.5 32 11.5C42 11.5 50 19.5 50 31"
        stroke="#8C5934"
        strokeWidth="2.8"
        strokeLinecap="round"
        fill="none"
      />

      {/* Cat Ears */}
      <path d="M18.5 23L17 11.5L26.5 18.5Z" fill="#DFB07C" stroke="#5A371E" strokeWidth="1.9" strokeLinejoin="round" />
      <path d="M20.2 21L19.5 14.5L24.5 18.2Z" fill="#F2BEAC" />
      <path d="M45.5 23L47 11.5L37.5 18.5Z" fill="#DFB07C" stroke="#5A371E" strokeWidth="1.9" strokeLinejoin="round" />
      <path d="M43.8 21L44.5 14.5L39.5 18.2Z" fill="#F2BEAC" />

      {/* Cat Body & Cozy Shoulders */}
      <path d="M17 55C17 47 23.5 43.5 32 43.5C40.5 43.5 47 47 47 55H17Z" fill="#F7E6CA" stroke="#5A371E" strokeWidth="1.9" strokeLinejoin="round" />

      {/* Cat Head */}
      <ellipse cx="32" cy="31.5" rx="16.5" ry="14" fill="#FAF0DC" stroke="#5A371E" strokeWidth="2" />
      {/* Caramel forehead tabby stripes */}
      <path d="M27.5 18.3c.8 2.5.8 4.2 0 5.5M32 17.8v5.8M36.5 18.3c-.8 2.5-.8 4.2 0 5.5" stroke="#CC8F57" strokeWidth="2.1" strokeLinecap="round" />
      {/* Left/Right soft ear patches */}
      <path d="M17 27c2.5-1.5 5-.5 6 2" fill="#E3B37E" opacity="0.5" />
      <path d="M47 27c-2.5-1.5-5-.5-6 2" fill="#E3B37E" opacity="0.5" />

      {/* Over-ear Headphone Cups */}
      <rect x="10.5" y="25.5" width="7" height="13.5" rx="3.5" fill="#8C5934" stroke="#5A371E" strokeWidth="1.9" />
      <rect x="12.2" y="28" width="2.2" height="8" rx="1" fill="#C48F5F" opacity="0.55" />
      <rect x="46.5" y="25.5" width="7" height="13.5" rx="3.5" fill="#8C5934" stroke="#5A371E" strokeWidth="1.9" />
      <rect x="49.5" y="28" width="2.2" height="8" rx="1" fill="#C48F5F" opacity="0.55" />

      {/* Rosy Cheeks */}
      <ellipse cx="21.5" cy="36.2" rx="3" ry="1.8" fill="#EE9E89" opacity="0.6" />
      <ellipse cx="42.5" cy="36.2" rx="3" ry="1.8" fill="#EE9E89" opacity="0.6" />

      {/* Round Glasses */}
      <circle cx="25.5" cy="32" r="5.3" fill="#FFF9EA" fillOpacity="0.45" stroke="#7A4B26" strokeWidth="1.7" />
      <circle cx="38.5" cy="32" r="5.3" fill="#FFF9EA" fillOpacity="0.45" stroke="#7A4B26" strokeWidth="1.7" />
      <path d="M30.8 31.8h2.4" stroke="#7A4B26" strokeWidth="1.7" strokeLinecap="round" />

      {/* Sparkling Happy Eyes */}
      <circle cx="25.5" cy="32" r="1.9" fill="#422410" />
      <circle cx="26.1" cy="31.3" r="0.65" fill="#FFFFFF" />
      <circle cx="38.5" cy="32" r="1.9" fill="#422410" />
      <circle cx="39.1" cy="31.3" r="0.65" fill="#FFFFFF" />

      {/* Tiny Nose & Cute Mouth */}
      <path d="M30.9 35.4h2.2l-1.1 1.2-1.1-1.2z" fill="#D87D6A" />
      <path d="M29.4 37.8c.9 1.1 2 1.1 2.6-.1.6 1.2 1.7 1.2 2.6.1" stroke="#5A371E" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />

      {/* Raised Cute Paws */}
      <ellipse cx="20.5" cy="48.5" rx="4.4" ry="4" transform="rotate(-14 20.5 48.5)" fill="#FAF0DC" stroke="#5A371E" strokeWidth="1.8" />
      <circle cx="19" cy="48" r="0.9" fill="#E8A295" />
      <circle cx="21.5" cy="47.5" r="0.9" fill="#E8A295" />
      <ellipse cx="43.5" cy="48.5" rx="4.4" ry="4" transform="rotate(14 43.5 48.5)" fill="#FAF0DC" stroke="#5A371E" strokeWidth="1.8" />
      <circle cx="42.5" cy="47.5" r="0.9" fill="#E8A295" />
      <circle cx="45" cy="48" r="0.9" fill="#E8A295" />
    </svg>
  );
}

/**
 * Renders the unique warm multi-color Cozy Lo-fi hand-drawn SVG illustration for any topic.
 */
export const TopicIllustration: React.FC<{
  cd: string;
  topic: string;
  keyId?: string;
  className?: string;
}> = ({ cd, topic, keyId, className = 'h-12 w-12' }) => {
  if (isAiSavedTopic({ key: keyId, cd, topic })) {
    return <PixelCatMascot variant="study" size={44} className={className} />;
  }
  const num = extractTopicNumber(cd, topic);
  switch (num) {
    case 1:
      return <EnvironmentIcon className={className} />;
    case 2:
      return <TechAiIcon className={className} />;
    case 3:
      return <FinanceIcon className={className} />;
    case 4:
      return <EducationIcon className={className} />;
    case 5:
      return <MediaIcon className={className} />;
    case 6:
      return <HealthIcon className={className} />;
    case 7:
      return <CareerIcon className={className} />;
    case 8:
      return <UrbanIcon className={className} />;
    case 9:
      return <ScienceIcon className={className} />;
    case 10:
      return <CultureTravelIcon className={className} />;
    default:
      return <EducationIcon className={className} />;
  }
};
