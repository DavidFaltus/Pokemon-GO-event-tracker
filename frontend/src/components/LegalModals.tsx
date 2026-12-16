import React from 'react';
import './LegalModals.css';
import type { Language } from '../data/translations';
import { X, Info, ShieldCheck, FileText, AlertTriangle, Mail } from 'lucide-react';

export type LegalModalType = 'about' | 'privacy' | 'terms' | 'disclaimer' | 'contact' | null;

interface LegalModalsProps {
  modalType: LegalModalType;
  lang: Language;
  onClose: () => void;
}

export const LegalModals: React.FC<LegalModalsProps> = ({ modalType, lang, onClose }) => {
  if (!modalType) return null;

  const renderContent = () => {
    switch (modalType) {
      case 'about':
        return (
          <>
            <h3>{lang === 'cs' ? 'O projektu PoGo Events' : 'About PoGo Events'}</h3>
            <p>
              {lang === 'cs'
                ? 'PoGo Events je nezávislá komunitní webová aplikace a redakční průvodce pro trenéry hry Pokémon GO. Autorem a hlavním vývojářem projektu je David Faltus.'
                : 'PoGo Events is an independent community web application and editorial strategy guide for Pokémon GO trainers worldwide, created and maintained by David Faltus.'}
            </p>
            <h3>{lang === 'cs' ? 'Metodika a zdroje dat' : 'Methodology & Data Sources'}</h3>
            <p>
              {lang === 'cs'
                ? 'Žebříčky raidů počítáme z herních statistik pomocí metriky Effective Rating (ER). PvP hodnocení využívá open-source data PvPoke (MIT License), druhová metadata vycházejí z PokéAPI (BSD-3-Clause License) a harmonogramy událostí ověřujeme proti oficiálním oznámením Pokémon GO.'
                : 'Raid rankings are computed independently using Effective Rating (ER). PvP insights reference open-source PvPoke data (MIT License), species metadata references PokéAPI (BSD-3-Clause License), and event schedules are verified against official Pokémon GO announcements.'}
            </p>
          </>
        );

      case 'privacy':
        return (
          <>
            <h3>{lang === 'cs' ? 'Zásady ochrany osobních údajů (Privacy Policy)' : 'Privacy Policy'}</h3>
            <p>
              {lang === 'cs'
                ? 'Vaše soukromí je pro nás důležité. Tyto zásady popisují, jaké informace shromažďujeme a jak s nimi nakládáme při používání webové stránky pogoevents.app.'
                : 'Your privacy is paramount. This Privacy Policy document outlines the types of information collected and recorded by pogoevents.app and how we use it.'}
            </p>

            <h3>{lang === 'cs' ? 'Google AdSense a soubory Cookie' : 'Google AdSense & Cookies'}</h3>
            <p>
              {lang === 'cs'
                ? 'Náš web využívá službu Google AdSense k zobrazování reklam. Google jako dodavatel třetí strany používá soubory cookie (např. DART cookie) k zobrazování reklam uživatelům na základě jejich předchozí návštěvy našeho webu nebo jiných webových stránek na internetu.'
                : "Our website uses Google AdSense to serve advertisements. Google, as a third-party vendor, uses cookies (including DART cookies) to serve ads based on users' prior visits to our site or other websites across the internet."}
            </p>
            <p>
              {lang === 'cs'
                ? 'Uživatelé mohou používání souborů DART cookie odmítnout v zásadách ochrany osobních údajů pro reklamní síť Google na adrese https://policies.google.com/technologies/ads.'
                : 'Users may opt out of DART cookies by visiting the Google Advertising Privacy Policy at https://policies.google.com/technologies/ads.'}
            </p>

            <h3>{lang === 'cs' ? 'Google Analytics a GDPR' : 'Google Analytics & GDPR Rights'}</h3>
            <p>
              {lang === 'cs'
                ? 'Používáme Google Analytics pro anonymizované měření návštěvnosti za účelem zlepšování funkčnosti webu. Neukládáme žádné osobní identifikovatelné údaje (PII). Uživatelé z EHP mohou spravovat své volby přes CMP lištu nebo v nastavení prohlížeče.'
                : 'We utilize Google Analytics to measure aggregate traffic anonymously. No personally identifiable information (PII) is stored. Users in the EEA/UK/CH may manage consent preferences via our CMP or browser settings at any time.'}
            </p>
          </>
        );

      case 'terms':
        return (
          <>
            <h3>{lang === 'cs' ? 'Podmínky použití webové aplikace' : 'Terms of Use'}</h3>
            <p>
              {lang === 'cs'
                ? 'Vstupem a používáním webové aplikace pogoevents.app souhlasíte s dodržováním těchto podmínek použití a všech platných zákonů.'
                : 'By accessing and using pogoevents.app, you accept and agree to be bound by these terms of use and all applicable laws and regulations.'}
            </p>
            <h3>{lang === 'cs' ? 'Omezení odpovědnosti za data' : 'Disclaimer of Data Accuracy'}</h3>
            <p>
              {lang === 'cs'
                ? 'Veškerá herní data, časy eventů a doporučení jsou poskytována „tak, jak jsou“ pro informační účely. Neručíme za případné neohlášené změny ze strany vývojářů hry Niantic, Inc. / Scopely, Inc.'
                : 'All game data, event timings, and counter recommendations are provided "as is" for informational purposes. We are not responsible for unannounced schedule alterations by Niantic, Inc. / Scopely, Inc.'}
            </p>
            <h3>{lang === 'cs' ? 'Pravidla používání' : 'Acceptable Use Rules'}</h3>
            <p>
              {lang === 'cs'
                ? 'Je zakázáno provádět jakékoliv automatizované přetěžování serveru (DDoS), zneužívat backendové API nebo obcházet bezpečnostní prvky webu.'
                : 'Automated overloading of servers, API abuse, or bypassing site security controls is strictly prohibited.'}
            </p>
          </>
        );

      case 'disclaimer':
        return (
          <>
            <h3>{lang === 'cs' ? 'Právní doložka, Ochranné známky & Licence' : 'Copyright, Trademarks & Open-Source Licenses'}</h3>
            <p>
              {lang === 'cs'
                ? 'Tato webová stránka je neoficiálním fanouškovským průvodcem a není nijak spojená, sponzorovaná ani schválená společnostmi Niantic, Inc., Scopely, Inc., The Pokémon Company, Nintendo Co., Ltd., Creatures Inc. ani Game Freak Inc.'
                : 'This website is an unofficial fan guide and is not affiliated with, endorsed, sponsored, or approved by Niantic, Inc., Scopely, Inc., The Pokémon Company, Nintendo Co., Ltd., Creatures Inc., or Game Freak Inc.'}
            </p>
            <p>
              {lang === 'cs'
                ? 'Pokémon a názvy Pokémon postav jsou ochrannými známkami společností Nintendo, Creatures Inc., GAME FREAK inc., The Pokémon Company a Niantic / Scopely. Veškeré grafické prvky a ochranné známky náleží jejich příslušným vlastníkům.'
                : 'Pokémon and Pokémon character names are trademarks of Nintendo, Creatures Inc., GAME FREAK inc., The Pokémon Company, and Niantic / Scopely. All images and trademarks belong to their respective owners.'}
            </p>
            <h3>{lang === 'cs' ? 'Open-source atribuce' : 'Open-Source Attributions'}</h3>
            <p>
              {lang === 'cs'
                ? 'PvP referenční data: PvPoke — Copyright (c) 2019 pvpoke (MIT License). Druhová metadata: PokéAPI — Copyright (c) 2013-2023 Paul Hallett and PokéAPI contributors (BSD-3-Clause License).'
                : 'PvP reference data: PvPoke — Copyright (c) 2019 pvpoke (MIT License). Species metadata: PokéAPI — Copyright (c) 2013-2023 Paul Hallett and PokéAPI contributors (BSD-3-Clause License).'}
            </p>
          </>
        );

      case 'contact':
        return (
          <>
            <h3>{lang === 'cs' ? 'Kontakt, Opravy & DMCA' : 'Contact, Corrections & DMCA'}</h3>
            <p>
              {lang === 'cs'
                ? 'Máte dotaz, návrh na novou funkci, žádost o opravu dat nebo jste objevili chybu? Rádi od vás uslyšíme!'
                : 'Have a question, data correction, DMCA notice, or bug report? We would love to hear from you!'}
            </p>
            <p style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'rgba(56, 189, 248, 0.1)', padding: '12px 16px', borderRadius: '10px', color: '#38bdf8' }}>
              <Mail size={18} />
              <span>Email: <strong>support@pogoevents.app</strong></span>
            </p>
          </>
        );

      default:
        return null;
    }
  };

  const getTitle = () => {
    switch (modalType) {
      case 'about': return lang === 'cs' ? 'O projektu' : 'About Project';
      case 'privacy': return lang === 'cs' ? 'Zásady soukromí' : 'Privacy Policy';
      case 'terms': return lang === 'cs' ? 'Podmínky použití' : 'Terms of Use';
      case 'disclaimer': return lang === 'cs' ? 'Právní doložka & Licence' : 'Disclaimer & Licenses';
      case 'contact': return lang === 'cs' ? 'Kontakt' : 'Contact Us';
      default: return '';
    }
  };

  const getIcon = () => {
    switch (modalType) {
      case 'about': return <Info size={20} color="#38bdf8" />;
      case 'privacy': return <ShieldCheck size={20} color="#10b981" />;
      case 'terms': return <FileText size={20} color="#f59e0b" />;
      case 'disclaimer': return <AlertTriangle size={20} color="#ef4444" />;
      case 'contact': return <Mail size={20} color="#a855f7" />;
      default: return null;
    }
  };

  const closeLabel =
    lang === 'cs' ? 'Zavřít' : lang === 'ja' ? '閉じる' : lang === 'ru' ? 'Закрыть' : 'Close';

  return (
    <div className="legal-modal-overlay" onClick={onClose}>
      <div
        className="legal-modal-card"
        role="dialog"
        aria-modal="true"
        aria-label={getTitle()}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="legal-modal-header">
          <h2>
            {getIcon()}
            {getTitle()}
          </h2>
          <button
            type="button"
            className="legal-modal-close"
            onClick={onClose}
            aria-label={closeLabel}
            title={closeLabel}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="legal-modal-body">
          {renderContent()}
        </div>
      </div>
    </div>
  );
};
