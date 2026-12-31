import chatLogoUrl from "./assets/logo/logo-white-160.png";
import chatAssistantAvatarUrl from "./assets/assistant-headset.png";
import { supabase, supabaseConfigured } from './supabase-client.js';
import { getAssistantReply } from './lib/assistant.js';
import { buildKnowledgeAnswer, getKnowledgeSearchQuery } from './lib/assistant-knowledge.js';
import { getChristmasReturnPath } from './lib/christmas-poster.js';
import {
  isNewYearGeneratorButtonActive,
  isChristmasHatActive
} from './lib/seasonal.js';

const assetUrls = import.meta.glob("./assets/*.{jpg,svg,webp}", { eager: true, query: "?url", import: "default" });
const assetUrl = (name) => assetUrls[`./assets/${name}`] || `assets/${name}`;

const webPhotos = import.meta.glob('./assets/photos-web/*.jpg', { eager: true, query: '?url', import: 'default' });
const thumbPhotos = import.meta.glob('./assets/photos-thumb/*.jpg', { eager: true, query: '?url', import: 'default' });
const photoKeys = Object.keys(webPhotos).sort();
const photoUrls = photoKeys.map((key) => webPhotos[key]);
const photoThumbUrls = photoKeys.map((key) => thumbPhotos[key.replace('photos-web', 'photos-thumb')] || webPhotos[key]);

const loadGalleryPhotos = (gallery) => {
  gallery.querySelectorAll('img[data-src]').forEach((img) => {
    img.addEventListener('error', () => {
      const tries = Number(img.dataset.tries || 0);
      if (tries >= 3) return;
      img.dataset.tries = String(tries + 1);
      window.setTimeout(() => { img.src = `${img.dataset.src}?r=${Date.now()}`; }, 400 * (tries + 1));
    });
    img.src = img.dataset.src;
  });
};

document.addEventListener('DOMContentLoaded', () => {
  const body = document.body;
  const page = body.dataset.page;

  if (supabaseConfigured && supabase) {
    let activeSession = null;
    let presenceUpdateInFlight = false;
    let lastPresenceUpdate = 0;
    const recordPresence = async () => {
      if (!activeSession?.user || document.visibilityState !== 'visible' || presenceUpdateInFlight) return;
      if (Date.now() - lastPresenceUpdate < 30_000) return;

      presenceUpdateInFlight = true;
      try {
        const { error } = await supabase.rpc('record_my_presence');
        if (error) {
          console.error('Could not update online presence:', error);
          return;
        }
        lastPresenceUpdate = Date.now();
      } catch (error) {
        console.error('Could not update online presence:', error);
      } finally {
        presenceUpdateInFlight = false;
      }
    };

    supabase.auth.onAuthStateChange((_event, session) => {
      activeSession = session;
      if (session?.user && document.visibilityState === 'visible') {
        window.setTimeout(() => { void recordPresence(); }, 0);
      }
    });

    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        console.error('Could not check the session for online presence:', error);
        return;
      }
      activeSession = data.session;
      void recordPresence();
    });

    window.setInterval(() => { void recordPresence(); }, 60_000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void recordPresence();
    });
  }

  if (page !== 'admin' && supabaseConfigured) {
    const applySiteControl = async () => {
      try {
        const { data, error } = await supabase.rpc('get_public_site_control');
        if (error) throw error;
        const control = Array.isArray(data) ? data[0] : null;
        if (!control || !['off', 'announcement', 'maintenance'].includes(control.mode)) {
          throw new Error('The server returned invalid site settings.');
        }
        if (control.mode === 'off') return;
        if (typeof control.message !== 'string' || !control.message.trim()) {
          throw new Error('The site-control message is missing.');
        }

        if (control.mode === 'announcement') {
          const banner = document.createElement('div');
          banner.className = 'site-announcement';
          banner.setAttribute('role', 'status');
          banner.textContent = control.message;
          body.prepend(banner);
          return;
        }

        body.classList.add('site-maintenance-active');
        for (const element of body.children) element.inert = true;
        const overlay = document.createElement('div');
        overlay.className = 'site-maintenance-overlay';
        overlay.setAttribute('role', 'alertdialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-labelledby', 'site-maintenance-title');
        const card = document.createElement('section');
        card.className = 'site-maintenance-card';
        const heading = document.createElement('h1');
        heading.id = 'site-maintenance-title';
        heading.tabIndex = -1;
        heading.textContent = 'We’ll be back soon';
        const message = document.createElement('p');
        message.textContent = control.message;
        card.append(heading, message);
        overlay.appendChild(card);
        body.appendChild(overlay);
        heading.focus();
      } catch (error) {
        console.error('Could not load the site announcement or maintenance notice:', error);
      }
    };
    void applySiteControl();
  }

  if (isChristmasHatActive()) body.classList.add('christmas-logo-hat');
  const newYearGeneratorButton = document.querySelector('[data-new-year-generator]');
  if (newYearGeneratorButton && isNewYearGeneratorButtonActive()) {
    newYearGeneratorButton.hidden = false;
  }
  const navLinks = document.querySelectorAll('.nav-links a, .mobile-menu a');
  navLinks.forEach((link) => {
    const target = link.getAttribute('href');
    if (page && target && target.includes(page)) {
      link.classList.add('active');
    }
  });

  document.querySelectorAll('.nav-links, .mobile-menu').forEach((navigation) => {
    if (navigation.querySelector('a[href="account.html"]')) return;
    const accountLink = document.createElement('a');
    accountLink.href = 'account.html';
    accountLink.textContent = 'Account';
    if (page === 'account') accountLink.classList.add('active');
    navigation.appendChild(accountLink);
  });

  const menuToggle = document.querySelector('.mobile-toggle');
  const mobileMenu = document.querySelector('.mobile-menu');

  if (menuToggle && mobileMenu) {
    const menuBackdrop = document.createElement('button');
    menuBackdrop.type = 'button';
    menuBackdrop.className = 'mobile-menu-backdrop';
    menuBackdrop.setAttribute('aria-label', 'Close navigation menu');
    document.body.appendChild(menuBackdrop);
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.setAttribute('aria-controls', 'mobile-navigation');
    mobileMenu.id = 'mobile-navigation';

    const closeMobileMenu = () => {
      mobileMenu.classList.remove('open');
      menuBackdrop.classList.remove('open');
      body.classList.remove('mobile-menu-open');
      menuToggle.classList.remove('is-open');
      menuToggle.setAttribute('aria-expanded', 'false');
    };

    const openMobileMenu = () => {
      mobileMenu.classList.add('open');
      menuBackdrop.classList.add('open');
      body.classList.add('mobile-menu-open');
      menuToggle.classList.add('is-open');
      menuToggle.setAttribute('aria-expanded', 'true');
    };

    menuToggle.addEventListener('click', () => {
      if (mobileMenu.classList.contains('open')) closeMobileMenu();
      else openMobileMenu();
    });

    menuBackdrop.addEventListener('click', closeMobileMenu);

    document.addEventListener('click', (event) => {
      if (!mobileMenu.classList.contains('open')) return;
      if (!mobileMenu.contains(event.target) && !menuToggle.contains(event.target)) {
        closeMobileMenu();
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeMobileMenu();
    });

    mobileMenu.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', closeMobileMenu);
    });
  }

  const year = document.getElementById('year');
  if (year) {
    year.textContent = new Date().getFullYear();
  }

  const footer = document.querySelector('.site-footer');
  const footerSocials = footer && footer.querySelector('.social-icons');
  if (footer && footerSocials) {
    const socialSection = document.createElement('section');
    socialSection.className = 'footer-social-band';
    socialSection.setAttribute('aria-labelledby', 'footer-social-title');

    const socialContainer = document.createElement('div');
    socialContainer.className = 'container';

    const socialTitle = document.createElement('h2');
    socialTitle.id = 'footer-social-title';
    socialTitle.className = 'footer-social-title';
    socialTitle.textContent = 'Follow Onchari Group';

    footerSocials.setAttribute('role', 'navigation');
    socialContainer.append(socialTitle, footerSocials);
    socialSection.append(socialContainer);
    footer.before(socialSection);
  }

  document.querySelectorAll('.faq-item').forEach((item) => {
    item.addEventListener('toggle', () => {
      if (!item.open) return;
      document.querySelectorAll('.faq-item[open]').forEach((openItem) => {
        if (openItem !== item) openItem.open = false;
      });
    });
  });

  if (page === 'service') {
    const services = {
      website: {
        label: 'Website design',
        title: 'A website that works as hard as you do.',
        intro: 'Polished digital spaces that make your business easier to trust, understand and choose.',
        description: 'From a focused landing page to a complete business website, we build experiences with clear structure and a confident visual direction.',
        items: ['Landing pages and business websites', 'Portfolio and service pages', 'Responsive layouts for every screen'],
        work: [['hero-cover.jpg', 'Brand website', 'A focused digital home for a growing brand.'], ['graphic-design-sample.jpg', 'Campaign landing page', 'Clear design that supports a strong message.'], ['app-development.svg', 'Digital product', 'A considered experience built around the user.']]
      },
      photography: {
        label: 'Photography',
        title: 'Images that make people stop and look.',
        intro: 'Professional photography for products, people, places and the moments that shape your brand.',
        description: 'We plan and create imagery that feels natural, considered and ready to use across your website, social channels and campaigns.',
        items: ['Portrait and personal brand sessions', 'Product and business photography', 'Event and campaign coverage'],
        work: [['portrait-session.jpg', 'Portrait session', 'Images with warmth, confidence and character.'], ['event-story.jpg', 'Event coverage', 'Visual moments that keep the story moving.'], ['hero-portrait.jpg', 'Production portraits', 'People and process captured with intention.']]
      },
      videography: {
        label: 'Videography',
        title: 'Give your story movement.',
        intro: 'Short-form video and event storytelling designed to hold attention and build connection.',
        description: 'We turn real moments, ideas and launches into focused video content with a clear beginning, feeling and next step.',
        items: ['Short-form social videos', 'Event and production coverage', 'Editing for brand campaigns'],
        work: [['hero-portrait.jpg', 'Production story', 'A visual look at the people behind the work.'], ['event-story.jpg', 'Event film', 'Energy and atmosphere shaped into a clear story.'], ['production-team.jpg', 'Brand content', 'Content made to build attention and trust.']]
      },
      property: {
        label: 'Property marketing',
        title: 'Present the place people want to see.',
        intro: 'Stronger property visuals and digital presentation for listings, agents and growing real estate brands.',
        description: 'We help properties make a better first impression with visual content and marketing that brings the right details forward.',
        items: ['Listing photography and visuals', 'Property-focused landing pages', 'Digital promotion for listings'],
        work: [['production-team.jpg', 'Property campaign', 'A strong visual first impression for a listing.'], ['hero-cover.jpg', 'Property promotion', 'Digital presentation designed to attract attention.'], ['event-story.jpg', 'Location story', 'Details and atmosphere brought forward clearly.']]
      },
      app: {
        label: 'App development',
        title: 'Useful digital products, made human.',
        intro: 'Mobile experiences that help people connect, return and get more from every interaction.',
        description: 'We turn a useful idea into a focused product experience, from the first screen through to a clear path for users.',
        items: ['Mobile product experiences', 'Simple, focused user flows', 'Launch-ready digital thinking'],
        work: [['app-development.svg', 'Chichi', 'Available on Google Play.'], ['app dev.webp', 'NBFA GROUP', 'In development.']]
      },
      design: {
        label: 'Graphics Design',
        title: 'Make your visual identity memorable.',
        intro: 'Distinctive graphics and brand assets that give your business a clear point of view.',
        description: 'We create practical visual systems that help your brand feel consistent across posters, logos, campaigns and everyday communication.',
        items: ['Logo and identity direction', 'Posters and campaign graphics', 'Social and marketing design assets'],
        work: [['graphic-design-sample.jpg', 'Campaign graphic', 'A memorable visual made for attention.'], ['portrait-session.jpg', 'Brand imagery', 'Photography that gives the identity more life.'], ['app-development.svg', 'Visual system', 'A consistent look across every touchpoint.']]
      }
    };
    const requestedService = new URLSearchParams(window.location.search).get('service');
    const serviceKey = Object.prototype.hasOwnProperty.call(services, requestedService) ? requestedService : 'website';
    const service = services[serviceKey];
    document.title = `${service.label} | Onchari Group`;
    document.getElementById('service-page-label').textContent = service.label;
    const servicePageTitle = document.getElementById('service-page-title');
    servicePageTitle.textContent = service.title;
    document.getElementById('service-page-intro').textContent = service.intro;
    document.getElementById('service-page-description').textContent = service.description;
    document.getElementById('service-detail-visual').className = `service-detail-visual service-visual-${serviceKey}`;
    document.getElementById('service-detail-list').replaceChildren(...service.items.map((item) => {
      const listItem = document.createElement('li');
      listItem.textContent = item;
      return listItem;
    }));

    const serviceWorkGrid = document.getElementById('service-work-grid');
    serviceWorkGrid.replaceChildren(...service.work.map(([imageName, title, copy]) => {
      const card = document.createElement('article');
      card.className = 'service-work-card';
      const imageFrame = document.createElement('div');
      imageFrame.className = 'service-work-image';
      const image = document.createElement('img');
      image.src = assetUrl(imageName);
      image.alt = title;
      image.loading = 'lazy';
      image.decoding = 'async';
      const label = document.createElement('span');
      label.textContent = service.label;
      imageFrame.append(image, label);
      const caption = document.createElement('div');
      caption.className = 'service-work-copy';
      const heading = document.createElement('h3');
      heading.textContent = title;
      const description = document.createElement('p');
      description.textContent = copy;
      caption.append(heading, description);
      card.append(imageFrame, caption);
      return card;
    }));
  }

  document.querySelectorAll('.crew-gallery-track img').forEach((image) => {
    const markPortrait = () => {
      if (image.naturalHeight > image.naturalWidth) image.classList.add('is-portrait');
      else image.classList.add('is-landscape');
    };
    if (image.complete) markPortrait();
    else image.addEventListener('load', markPortrait, { once: true });
  });

  const chichiPlayStoreUrl = 'https://play.google.com/store/apps/details?id=com.onchari.chichi&pcampaignid=web_share';
  const serviceShowcases = {
    website: { title: 'Website design', samples: [['hero-cover.jpg', 'Brand website', 'A focused digital home for a growing brand.'], ['graphic-design-sample.jpg', 'Campaign landing page', 'Clear design that supports a strong message.'], ['app-development.svg', 'Digital product', 'A considered experience built around the user.']] },
    photography: { title: 'Photography', samples: [['portrait-session.jpg', 'Portrait session', 'Images with warmth, confidence and character.'], ['event-story.jpg', 'Event coverage', 'Visual moments that keep the story moving.'], ['hero-portrait.jpg', 'Production portraits', 'People and process captured with intention.']] },
    videography: { title: 'Videography', emptyMessage: 'No videos yet.' },
    property: { title: 'Property marketing', samples: [['production-team.jpg', 'Property campaign', 'A strong visual first impression for a listing.'], ['hero-cover.jpg', 'Property promotion', 'Digital presentation designed to attract attention.'], ['event-story.jpg', 'Location story', 'Details and atmosphere brought forward clearly.']] },
    app: { title: 'App development', samples: [['app-development.svg', 'Chichi', 'A mobile experience that keeps your favorite people just a tap away.', chichiPlayStoreUrl], ['app dev.webp', 'NBFA GROUP', 'Our second app is currently in development.']] },
    design: { title: 'Graphics Design', emptyMessage: 'Still in development.' }
  };

  const websiteSites = [
    ['Get Fans Kenya', 'getfanskenya.store', 'https://www.getfanskenya.store', 'https://www.getfanskenya.store'],
    ['La Famille Jérant', 'lafamillejerant.store', 'https://lafamillejerant.store', 'https://lafamillejerant.store'],
    ['Onchari Group', 'oncharigroup.com', 'https://oncharigroup.com', 'index.html?embed=1']
  ];

  const closeShowcase = () => {
    const showcase = document.querySelector('.service-showcase-modal');
    if (showcase) showcase.remove();
    document.body.classList.remove('showcase-open');
  };

  const openShowcase = (serviceKey) => {
    const service = serviceShowcases[serviceKey];
    if (!service) return;
    closeShowcase();
    const showcase = document.createElement('div');
    showcase.className = 'service-showcase-modal';
    const samplesHtml = serviceKey === 'website'
      ? `<div class="website-site-grid">${websiteSites.map(([name, domain, url, preview]) => `<div class="website-site-card" data-url="${url}" data-preview="${preview}" data-name="${name}"><span class="website-site-bar"><i></i><i></i><i></i><span>${domain}</span></span><span class="website-site-preview"><iframe src="${preview}" title="${name} live preview" loading="lazy" tabindex="-1" sandbox="allow-scripts allow-same-origin" referrerpolicy="no-referrer"></iframe></span><span class="website-site-body"><strong>${name}</strong><span class="website-site-actions"><button class="website-site-visit" type="button">Visit site</button><a class="website-site-contact" href="contact.html">Start a conversation</a></span></span></div>`).join('')}</div>`
      : serviceKey === 'photography'
      ? `<div class="service-photo-gallery">${photoThumbUrls.map((url, index) => `<img data-src="${url}" alt="Onchari Group photography ${index + 1}" decoding="async" />`).join('')}</div>`
      : serviceKey === 'property'
      ? '<div class="service-tiktok-embed"><blockquote class="tiktok-embed" cite="https://www.tiktok.com/@homeplugkenya" data-unique-id="homeplugkenya" data-embed-type="creator"><section><a target="_blank" rel="noopener noreferrer" href="https://www.tiktok.com/@homeplugkenya">@homeplugkenya</a></section></blockquote></div>'
      : service.emptyMessage
      ? `<p class="service-showcase-empty">${service.emptyMessage}</p>`
      : `<div class="service-sample-grid${serviceKey === 'app' ? ' app-sample-grid' : ''}">${service.samples.map(([image, title, copy, link]) => `<article><div class="service-sample-image"><img src="${assetUrl(image)}" alt="${title}" /></div><h3>${title}</h3><p>${copy}</p>${link ? `<a class="service-app-link" href="${link}" target="_blank" rel="noopener noreferrer">View on Google Play</a>` : serviceKey === 'app' ? '<span class="service-app-status">In development</span>' : ''}</article>`).join('')}</div>`;
    showcase.innerHTML = `<button class="service-showcase-backdrop" type="button" aria-label="Close service showcase"></button><section class="service-showcase-dialog" role="dialog" aria-modal="true" aria-labelledby="service-showcase-title"><button class="service-showcase-close" type="button" aria-label="Close service showcase">&times;</button><span class="kicker">Explore service</span><h2 id="service-showcase-title">${service.title}</h2>${samplesHtml}${serviceKey === 'website' ? '' : '<a class="button" href="contact.html">Start a conversation</a>'}</section>`;
    document.body.appendChild(showcase);
    document.body.classList.add('showcase-open');
    if (serviceKey === 'property') {
      const tiktokEmbedScript = document.createElement('script');
      tiktokEmbedScript.async = true;
      tiktokEmbedScript.src = 'https://www.tiktok.com/embed.js';
      showcase.appendChild(tiktokEmbedScript);
    }
    const gallery = showcase.querySelector('.service-photo-gallery');
    const fitPreviews = () => showcase.querySelectorAll('.website-site-preview').forEach((box) => {
      box.style.setProperty('--preview-scale', String(box.clientWidth / 1280));
    });
    if (showcase.querySelector('.website-site-preview')) {
      fitPreviews();
      new ResizeObserver(fitPreviews).observe(showcase.querySelector('.website-site-grid'));
    }
    if (gallery) loadGalleryPhotos(gallery, showcase.querySelector('.service-showcase-dialog'));
    showcase.querySelectorAll('.service-showcase-close, .service-showcase-backdrop').forEach((button) => button.addEventListener('click', closeShowcase));
  };

  document.addEventListener('click', (event) => {
    const siteCard = event.target.closest('.website-site-card');
    if (siteCard && !event.target.closest('.website-site-contact')) {
      event.preventDefault();
      const url = siteCard.dataset.url;
      document.querySelector('.site-popup')?.remove();
      const popup = document.createElement('div');
      popup.className = 'site-popup';
      popup.setAttribute('role', 'dialog');
      popup.setAttribute('aria-modal', 'true');
      popup.innerHTML = '<div class="site-popup-card"><div class="site-popup-bar"><strong></strong><span class="site-popup-actions"><a class="site-popup-external" target="_blank" rel="noopener noreferrer">Open in new tab</a><button class="site-popup-close" type="button" aria-label="Close">&times;</button></span></div><iframe sandbox="allow-scripts allow-forms allow-popups" referrerpolicy="no-referrer"></iframe></div>';
      popup.querySelector('strong').textContent = siteCard.dataset.name;
      popup.querySelector('.site-popup-external').href = url;
      popup.querySelector('iframe').src = siteCard.dataset.preview || url;
      popup.querySelector('iframe').title = siteCard.dataset.name;
      const close = () => { popup.remove(); document.removeEventListener('keydown', onKey, true); };
      const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
      popup.addEventListener('click', (e) => { if (e.target === popup || e.target.closest('.site-popup-close')) close(); });
      document.addEventListener('keydown', onKey, true);
      document.body.appendChild(popup);
      return;
    }
    const card = event.target.closest('.service-feature');
    const trigger = event.target.closest('[data-service-showcase]') || card?.querySelector('[data-service-showcase]');
    if (!trigger) return;
    event.preventDefault();
    openShowcase(trigger.dataset.serviceShowcase);
  });
  document.querySelectorAll('.service-feature').forEach((card) => {
    const trigger = card.querySelector('[data-service-showcase]');
    const image = card.querySelector('.service-image');
    if (!trigger || !image) return;
    image.setAttribute('role', 'button');
    image.setAttribute('tabindex', '0');
    image.setAttribute('aria-label', `Open ${card.querySelector('h3')?.textContent || 'service'} gallery`);
    image.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      openShowcase(trigger.dataset.serviceShowcase);
    });
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeShowcase();
  });

  const modal = document.getElementById('hero-modal');
  const modalTitle = document.getElementById('hero-modal-title');
  const modalCopy = document.getElementById('hero-modal-copy');
  const modalLink = document.getElementById('hero-modal-link');
  const modalContent = {
    project: {
      title: 'Start a project',
      copy: 'Tell us what you are building and we will help shape the right digital direction for it.',
      link: 'contact.html',
      label: 'Continue to contact'
    },
    work: {
      title: 'Explore our work',
      copy: 'See how web design, media production and brand strategy come together across our selected projects.',
      link: 'work.html',
      label: 'View selected work'
    },
    app: {
      title: 'Chichi app',
      copy: 'A simple mobile experience that keeps your favorite people just a tap away.',
      link: chichiPlayStoreUrl,
      label: 'View Chichi on Google Play'
    }
  };

  const closeModal = () => {
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('modal-open');
  };

  window.openHeroModal = (type) => {
    const content = modalContent[type];
    if (!modal || !content) return;
    modalTitle.textContent = content.title;
    modalCopy.textContent = content.copy;
    modalLink.href = content.link;
    modalLink.textContent = content.label;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
  };

  window.closeHeroModal = closeModal;

  window.openServiceModal = (trigger) => {
    if (!trigger) return;
    modalTitle.textContent = trigger.dataset.serviceTitle;
    modalCopy.textContent = trigger.dataset.serviceCopy;
    modalLink.href = 'contact.html';
    modalLink.textContent = 'Start a conversation';
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
  };

  if (modal) {
    document.addEventListener('click', (event) => {
      const trigger = event.target.closest('[data-modal]');
      if (!trigger) return;
      if (trigger.dataset.modal === 'service') {
        event.preventDefault();
        window.openServiceModal(trigger);
        return;
      }
      event.preventDefault();
      window.openHeroModal(trigger.dataset.modal);
    });

    modal.querySelectorAll('[data-modal-close]').forEach((closeButton) => {
      closeButton.addEventListener('click', closeModal);
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeModal();
    });
  }

  const chatWidget = document.createElement('div');
  chatWidget.className = 'chat-widget';
  chatWidget.innerHTML = `
    <button class="chat-launcher" type="button" aria-label="Open M100, the Onchari Group chatbot" aria-expanded="false">
      <img class="chat-launcher-avatar" src="${chatAssistantAvatarUrl}" alt="" width="42" height="42" />
      <span class="chat-unread-badge" hidden></span>
    </button>
    <button class="chat-backdrop" type="button" aria-label="Close quote chat"></button>
    <section class="chat-panel" aria-label="M100, the Onchari Group chatbot" aria-hidden="true">
      <header class="chat-header"><div class="chat-header-identity"><img class="chat-header-avatar" src="${chatAssistantAvatarUrl}" alt="" aria-hidden="true" width="42" height="42" /><div><strong>M100</strong><span><i></i> Chatbot assistant for Onchari Group</span></div></div><button class="chat-close" type="button" aria-label="Close chat">&times;</button></header>
      <nav class="chat-view-tabs" aria-label="Assistant views">
        <button class="chat-view-tab is-active" type="button" data-chat-view="assistant">Assistant</button>
        <button class="chat-view-tab" type="button" data-chat-view="messages">Messages <span class="chat-view-unread" hidden></span></button>
      </nav>
      <div class="chat-view-panel is-active" data-chat-panel="assistant">
        <div class="chat-messages" aria-live="polite"></div>
        <div class="chat-prompts"><button type="button" data-chat-prompt="What service would suit my business?">Find a service</button><button type="button" data-chat-prompt="I need a quote">Get a quote</button><button type="button" data-chat-prompt="Can I see your work?">See your work</button></div>
        <form class="chat-form"><input type="text" aria-label="Message M100" placeholder="Tell me what you need..." autocomplete="off" /><button type="submit" aria-label="Send message">Send</button></form>
      </div>
      <div class="chat-view-panel" data-chat-panel="messages" hidden>
        <p class="support-account-label" hidden></p>
        <div class="chat-messages support-message-history" aria-live="polite" hidden></div>
        <div class="support-signin-panel">
          <p>Sign in with Google to leave us a message and see our replies.</p>
          <button class="button-ghost google-sign-in support-signin-button" type="button"><span aria-hidden="true">G</span> Sign in with Google</button>
          <p class="support-message-status" role="status" aria-live="polite"></p>
        </div>
        <form class="chat-form support-message-form" hidden>
          <textarea maxlength="2000" rows="2" aria-label="Message Onchari Group" placeholder="Write your message" required></textarea>
          <button type="submit">Send</button>
          <p class="support-message-status" role="status" aria-live="polite"></p>
        </form>
      </div>
    </section>`;
  document.body.appendChild(chatWidget);

  const chatLauncher = chatWidget.querySelector('.chat-launcher');
  const chatBackdrop = chatWidget.querySelector('.chat-backdrop');
  const chatPanel = chatWidget.querySelector('.chat-panel');
  const chatClose = chatWidget.querySelector('.chat-close');
  const chatMessages = chatWidget.querySelector('.chat-messages');
  const chatForm = chatWidget.querySelector('.chat-form');
  const chatInput = chatWidget.querySelector('input');
  const chatPrompts = chatWidget.querySelectorAll('[data-chat-prompt]');
  const chatViewTabs = chatWidget.querySelectorAll('[data-chat-view]');
  const chatViewPanels = chatWidget.querySelectorAll('[data-chat-panel]');
  const supportHistory = chatWidget.querySelector('.support-message-history');
  const supportSignInPanel = chatWidget.querySelector('.support-signin-panel');
  const supportSignInButton = chatWidget.querySelector('.support-signin-button');
  const supportMessageForm = chatWidget.querySelector('.support-message-form');
  const supportMessageInput = supportMessageForm.querySelector('textarea');
  const supportAccountLabel = chatWidget.querySelector('.support-account-label');
  const supportStatus = chatWidget.querySelector('.support-message-form .support-message-status');
  const supportSignInStatus = chatWidget.querySelector('.support-signin-panel .support-message-status');
  const unreadBadges = [chatWidget.querySelector('.chat-unread-badge'), chatWidget.querySelector('.chat-view-unread')];
  let activeChatView = 'assistant';
  let supportClient = null;
  let supportUser = null;
  let supportChannel = null;
  let unreadMessageCount = 0;
  let supportSessionVersion = 0;
  let leadStep = 0;
  let lastTopic = 'Onchari Group';
  let lastDestination = '';

  const chatVisualViewport = window.visualViewport;
  const updateChatViewport = () => {
    if (!chatVisualViewport) return;
    const composerFocused = document.activeElement === chatInput || document.activeElement === supportMessageInput;
    const keyboardInset = Math.max(0, window.innerHeight - chatVisualViewport.offsetTop - chatVisualViewport.height);
    const keyboardOpen = window.matchMedia('(max-width: 640px)').matches
      && chatPanel.classList.contains('is-open')
      && composerFocused
      && keyboardInset > 100;
    chatWidget.style.setProperty('--chat-visible-height', `${chatVisualViewport.height}px`);
    chatWidget.style.setProperty('--chat-keyboard-inset', `${keyboardOpen ? keyboardInset : 0}px`);
    document.body.classList.toggle('chat-keyboard-open', keyboardOpen);
    if (keyboardOpen) {
      const activeMessages = activeChatView === 'assistant' ? chatMessages : supportHistory;
      activeMessages.scrollTop = activeMessages.scrollHeight;
    }
  };
  if (chatVisualViewport) {
    chatVisualViewport.addEventListener('resize', updateChatViewport);
    chatVisualViewport.addEventListener('scroll', updateChatViewport);
    [chatInput, supportMessageInput].forEach((input) => {
      input.addEventListener('focus', updateChatViewport);
      input.addEventListener('blur', () => window.setTimeout(updateChatViewport, 120));
    });
  }

  const cleanLeadName = (text) => text.trim().replace(/^(i am|i'm|im|my name is|am)\s+/i, '').replace(/[.!?,]+$/, '').trim() || 'there';
  const looksLikeName = (text) => {
    const value = text.toLowerCase().trim();
    const requestWords = ['quote', 'price', 'cost', 'need', 'help', 'website', 'photo', 'video', 'property', 'design', 'app', 'service', 'my name', 'what name', "what's my", 'who am i'];
    return value.length > 1 && !requestWords.some((word) => value.includes(word)) && cleanLeadName(text).split(/\s+/).length <= 4;
  };

  sessionStorage.removeItem('og-chat-visitor');
  let visitor = null;
  try {
    const savedVisitor = JSON.parse(sessionStorage.getItem('og-chat-visitor-consented') || 'null');
    if (savedVisitor?.typed && savedVisitor?.consented && savedVisitor?.contact) visitor = savedVisitor;
  } catch {
    sessionStorage.removeItem('og-chat-visitor-consented');
  }
  let contactConsent = Boolean(visitor);
  let contactConsentPending = false;
  let intakeStep = 0;
  let intakeName = '';
  const chatPromptBar = chatWidget.querySelector('.chat-prompts');
  const validContact = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) || value.replace(/\D/g, '').length >= 9;
  const saveConsentVisitor = () => {
    if (!visitor?.contact) return;
    contactConsent = true;
    visitor = { ...visitor, typed: true, consented: true };
    sessionStorage.setItem('og-chat-visitor-consented', JSON.stringify(visitor));
  };
  const requestContactConsent = () => {
    if (contactConsent && visitor?.contact) {
      intakeName = visitor.name || '';
      leadStep = 2;
      addChatMessage('You have already chosen to share contact details for follow-up in this session. What would you like the team to help with?');
      return;
    }
    contactConsentPending = true;
    addChatMessage('Would you like the team to contact you? Sharing your name and email or phone is optional. Reply yes to share details, or no to keep chatting without them.');
  };

  const visitorReady = (async () => {
    if (visitor || !hasStoredSession()) return;
    try {
      const { supabase, supabaseConfigured } = await import('./supabase-client.js');
      if (!supabaseConfigured) return;
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;
      if (!user) return;
      const { data: profile } = await supabase.from('profiles').select('display_name, phone').eq('id', user.id).maybeSingle();
      const contact = user.email || profile?.phone;
      if (!contact) return;
      visitor = { name: profile?.display_name || user.user_metadata?.full_name || contact, contact };
    } catch {
      // Fall back to asking the visitor.
    }
  })();

  const setSupportStatus = (element, message, isError = false) => {
    element.textContent = message;
    element.classList.toggle('is-error', isError);
  };

  const updateUnreadBadges = (count) => {
    unreadMessageCount = count;
    unreadBadges.forEach((badge) => {
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.hidden = count < 1;
    });
    chatLauncher.setAttribute('aria-label', count
      ? `Open M100, the Onchari Group chatbot, ${count} unread messages`
      : 'Open M100, the Onchari Group chatbot');
  };

  const renderSupportMessages = (rows) => {
    supportHistory.replaceChildren();
    if (!rows.length) {
      const empty = document.createElement('p');
      empty.className = 'support-message-empty';
      empty.textContent = 'No messages yet. Send us a message here.';
      supportHistory.appendChild(empty);
      return;
    }

    rows.forEach((row) => {
      const message = document.createElement('article');
      message.className = `chat-message ${row.sender_role === 'customer' ? 'visitor' : 'support-staff-message'}`;
      const sender = document.createElement('span');
      sender.className = 'support-message-sender';
      sender.textContent = row.sender_role === 'customer' ? 'You' : 'Onchari Group';
      const body = document.createElement('p');
      body.textContent = row.body;
      const time = document.createElement('time');
      time.dateTime = row.created_at;
      time.textContent = new Intl.DateTimeFormat('en-KE', {
        dateStyle: 'medium',
        timeStyle: 'short'
      }).format(new Date(row.created_at));
      message.append(sender, body, time);
      supportHistory.appendChild(message);
    });
    supportHistory.scrollTop = supportHistory.scrollHeight;
  };

  const refreshSupportUnread = async () => {
    if (!supportClient || !supportUser) return;
    const { count, error } = await supportClient
      .from('contact_messages')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', supportUser.id)
      .eq('sender_role', 'staff')
      .is('customer_read_at', null);
    if (error) {
      setSupportStatus(supportStatus, `Could not check unread messages: ${error.message}`, true);
      return;
    }
    updateUnreadBadges(count || 0);
  };

  const loadSupportMessages = async (markRead = activeChatView === 'messages') => {
    if (!supportClient || !supportUser) return;
    const version = supportSessionVersion;
    const { data, error } = await supportClient
      .from('contact_messages')
      .select('id, sender_role, body, created_at, customer_read_at')
      .eq('user_id', supportUser.id)
      .order('created_at', { ascending: true })
      .limit(500);
    if (version !== supportSessionVersion) return;
    if (error) {
      setSupportStatus(supportStatus, `Could not load messages: ${error.message}`, true);
      return;
    }

    const rows = data || [];
    renderSupportMessages(rows);
    const hasUnreadReplies = rows.some((row) => row.sender_role === 'staff' && !row.customer_read_at);
    if (hasUnreadReplies && markRead) {
      const { error: readError } = await supportClient
        .from('contact_messages')
        .update({ customer_read_at: new Date().toISOString() })
        .eq('user_id', supportUser.id)
        .eq('sender_role', 'staff')
        .is('customer_read_at', null);
      if (readError) {
        setSupportStatus(supportStatus, `Replies loaded, but could not mark them read: ${readError.message}`, true);
        await refreshSupportUnread();
      } else {
        updateUnreadBadges(0);
        setSupportStatus(supportStatus, 'You are viewing the latest replies.');
      }
    } else {
      setSupportStatus(supportStatus, '');
      await refreshSupportUnread();
    }
  };

  const setChatView = (view) => {
    activeChatView = view;
    chatViewTabs.forEach((tab) => tab.classList.toggle('is-active', tab.dataset.chatView === view));
    chatViewPanels.forEach((panel) => {
      const isActive = panel.dataset.chatPanel === view;
      panel.hidden = !isActive;
      panel.classList.toggle('is-active', isActive);
    });
    if (view === 'messages' && supportUser) loadSupportMessages();
    if (view === 'assistant') chatInput.focus();
  };

  const setSupportSession = async (session) => {
    const version = ++supportSessionVersion;
    supportUser = session?.user || null;
    if (supportChannel && supportClient) {
      await supportClient.removeChannel(supportChannel);
      supportChannel = null;
    }
    if (!supportUser) {
      supportHistory.replaceChildren();
      supportHistory.hidden = true;
      supportSignInPanel.hidden = false;
      supportMessageForm.hidden = true;
      supportAccountLabel.hidden = true;
      updateUnreadBadges(0);
      return;
    }

    supportHistory.hidden = false;
    supportSignInPanel.hidden = true;
    supportMessageForm.hidden = false;
    supportAccountLabel.hidden = false;
    supportAccountLabel.textContent = `Signed in as ${supportUser.email || 'Google account'}`;
    setSupportStatus(supportSignInStatus, '');
    await loadSupportMessages(false);
    if (version !== supportSessionVersion || !supportUser) return;

    supportChannel = supportClient
      .channel(`contact-customer-${supportUser.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'contact_messages',
        filter: `user_id=eq.${supportUser.id}`
      }, () => {
        if (activeChatView === 'messages') loadSupportMessages();
        else refreshSupportUnread();
      })
      .subscribe();

    if (sessionStorage.getItem('og-open-customer-messages') === '1') {
      sessionStorage.removeItem('og-open-customer-messages');
      setChatView('messages');
      openChat(false);
    }
  };

  const initializeSupportInbox = async () => {
    const { supabase, supabaseConfigured } = await import('./supabase-client.js');
    if (!supabaseConfigured || !supabase) {
      supportHistory.hidden = true;
      supportSignInPanel.hidden = false;
      supportSignInButton.disabled = true;
      setSupportStatus(supportSignInStatus, 'Sign-in is not available right now.', true);
      return;
    }

    supportClient = supabase;
    supportClient.auth.onAuthStateChange((_event, session) => {
      window.setTimeout(() => setSupportSession(session), 0);
    });
    const { data, error } = await supportClient.auth.getSession();
    if (error) {
      supportHistory.hidden = true;
      supportSignInPanel.hidden = false;
      setSupportStatus(supportSignInStatus, `Could not check sign-in: ${error.message}`, true);
      return;
    }
    await setSupportSession(data.session);
    if (!data.session && sessionStorage.getItem('og-open-customer-messages') === '1') {
      sessionStorage.removeItem('og-open-customer-messages');
    }
  };

  supportSignInButton.addEventListener('click', async () => {
    if (!supportClient) {
      setSupportStatus(supportSignInStatus, 'Sign-in is still loading. Please try again in a moment.', true);
      return;
    }
    supportSignInButton.disabled = true;
    setSupportStatus(supportSignInStatus, 'Opening Google account selection…');
    sessionStorage.setItem('og-open-customer-messages', '1');
    const { error } = await supportClient.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}${window.location.pathname}${window.location.search}`,
        queryParams: { prompt: 'select_account' }
      }
    });
    if (error) {
      sessionStorage.removeItem('og-open-customer-messages');
      supportSignInButton.disabled = false;
      setSupportStatus(supportSignInStatus, `Could not sign in: ${error.message}`, true);
    }
  });

  supportMessageForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const body = supportMessageInput.value.trim();
    if (!body || !supportUser || !supportClient) return;
    const submitButton = supportMessageForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    setSupportStatus(supportStatus, 'Sending message…');
    const { error } = await supportClient.from('contact_messages').insert({
      user_id: supportUser.id,
      sender_id: supportUser.id,
      sender_role: 'customer',
      body
    });
    submitButton.disabled = false;
    if (error) {
      setSupportStatus(supportStatus, `Could not send message: ${error.message}`, true);
      return;
    }
    supportMessageInput.value = '';
    setSupportStatus(supportStatus, 'Message sent.');
    await loadSupportMessages();
  });

  const chatSessionId = sessionStorage.getItem('og-chat-session') || (() => {
    const id = crypto.randomUUID();
    sessionStorage.setItem('og-chat-session', id);
    return id;
  })();

  const logChat = async (body, sender) => {
    try {
      const { supabase, supabaseConfigured } = await import('./supabase-client.js');
      if (!supabaseConfigured) return;
      const { data } = await supabase.auth.getSession();
      const loggedBody = contactConsent
        ? body.slice(0, 2000)
        : body.slice(0, 2000)
          .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[contact details withheld]')
          .replace(/[+]?\d[\d ()-]{7,}\d/g, '[contact details withheld]');
      const { error } = await supabase.from('chat_logs').insert({
        session_id: chatSessionId,
        user_id: contactConsent ? data.session?.user?.id ?? null : null,
        sender,
        body: loggedBody,
        page: window.location.pathname.slice(0, 200),
        visitor_name: contactConsent ? visitor?.name?.slice(0, 120) ?? null : null,
        visitor_contact: contactConsent ? visitor?.contact?.slice(0, 160) ?? null : null
      });
      if (error) console.error('Could not save assistant chat message:', error.message);
    } catch (error) {
      console.error('Could not save assistant chat message:', error);
    }
  };

  const addChatMessage = (text, sender = 'assistant', log = true) => {
    const message = document.createElement('p');
    message.className = `chat-message ${sender}`;
    message.textContent = text;
    chatMessages.appendChild(message);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    if (log) {
      logChat(text, sender === 'visitor' ? 'visitor' : 'assistant');
    }
  };

  const respondTo = async (text) => {
    const lower = text.toLowerCase();
    if (contactConsentPending) {
      if (/^(no|nope|not now|keep chatting|skip)( please)?[.! ]*$/.test(lower)) {
        contactConsentPending = false;
        intakeStep = 0;
        leadStep = 0;
        addChatMessage('No problem. You can keep chatting without sharing contact details. If you want follow-up later, just ask.');
        return;
      }
      if (!/^(yes|yeah|yep|sure|okay|ok|go ahead)( please)?[.! ]*$/.test(lower)) {
        addChatMessage('Please reply yes if you want the team to contact you, or no to continue without sharing contact details.');
        return;
      }
      contactConsentPending = false;
      if (visitor?.contact) {
        saveConsentVisitor();
        intakeName = visitor.name || '';
        leadStep = 2;
        addChatMessage('Thanks. What would you like the team to help you with? You can describe the project in your own words.');
      } else {
        contactConsent = true;
        intakeStep = 1;
        chatPromptBar.hidden = true;
        addChatMessage('Thanks. What name should the team use when they follow up?');
      }
      return;
    }
    if (intakeStep > 0 && /^(no|nope|not now|stop|cancel|skip)( please)?[.! ]*$/.test(lower)) {
      contactConsent = false;
      intakeStep = 0;
      intakeName = '';
      visitor = null;
      sessionStorage.removeItem('og-chat-visitor-consented');
      chatPromptBar.hidden = false;
      addChatMessage('No problem. I will not save contact details or ask for follow-up. You can continue chatting without them.');
      return;
    }
    if (intakeStep === 1) {
      if (!looksLikeName(text) || /^(hi|hello|hey|yo|sup|hola)\b/.test(lower)) {
        addChatMessage('Please enter the name you want the team to use, or say no to stop sharing details.');
        return;
      }
      intakeName = cleanLeadName(text);
      intakeStep = 2;
      addChatMessage(`Thanks, ${intakeName}. What email or phone number would you like the team to use?`);
      return;
    }
    if (intakeStep === 2) {
      const contact = text.trim();
      if (!validContact(contact)) {
        addChatMessage('That does not look like an email or phone number. Please check it, or say no to stop sharing details.');
        return;
      }
      visitor = { name: intakeName, contact, typed: true, consented: true };
      contactConsent = true;
      sessionStorage.setItem('og-chat-visitor-consented', JSON.stringify(visitor));
      intakeStep = 0;
      chatPromptBar.hidden = false;
      leadStep = 2;
      addChatMessage(`Thanks, ${intakeName}. I’ll share this contact with the team for follow-up. What would you like help with?`);
      return;
    }
    if (leadStep === 2) {
      leadStep = 0;
      if (/^(no|nope|stop|cancel|not now)( please)?[.! ]*$/.test(lower)) {
        contactConsent = false;
        visitor = null;
        intakeName = '';
        sessionStorage.removeItem('og-chat-visitor-consented');
        addChatMessage('Understood. I will not send a new follow-up or attach more messages to those details. Information already shared remains in this chat record.');
        return;
      }
      addChatMessage('Thanks. I’ve shared your project details for follow-up using the contact you chose to provide. You can also reach the team at oncharigroup@gmail.com or +254 750 600 715.');
      return;
    }
    if (lower.includes('contact me') || lower.includes('call me') || lower.includes('reach out to me') || lower.includes('follow up with me')) {
      requestContactConsent();
      return;
    }
    const faqReply = getAssistantReply(text);
    if (faqReply) {
      addChatMessage(faqReply);
      return;
    }
    if (lower.includes('who made') || lower.includes('who created') || lower.includes('creator')) {
      addChatMessage('I was created by Anthony Onchari, the person behind Onchari Group. He brings the creative direction, the business sense and the “we can make this work” energy. I am proudly on his team.');
    } else if (lower.includes('who do you work with') || lower.includes('who are your clients') || lower.includes('who do you help') || lower.includes('target audience')) {
      addChatMessage('Onchari works with businesses, creators and personal projects that need a clearer digital or visual presence. That can mean building a first website, refreshing a brand, creating photo or video content, promoting a property, or shaping a focused app experience.');
    } else if (lower.includes('about onchari') || lower.includes('what is onchari') || lower.includes('tell me about the company') || lower.includes('all about us') || lower.includes('about us') || lower === 'company') {
      addChatMessage('Onchari Group is a creative and digital company led by founder Anthony Onchari in Utawala, Nairobi, Kenya. With 5+ years of experience, the team helps businesses, creators and personal projects with website design, photography, videography, property marketing, app development, and logo, poster and graphic design. Work can be handled remotely too. The approach is to understand the goal, clarify the message, then create practical work that fits the brand.');
    } else if (lower.includes('mission') || lower.includes('believe') || lower.includes('approach') || lower.includes('values')) {
      addChatMessage('The Onchari approach is practical and human: understand the real goal, make the message clear, create work that feels like the brand, and keep the next step simple. Looking good matters, but helping the business move matters more.');
    } else if (lower.includes('how long') || lower.includes('years') || lower.includes('experience')) {
      addChatMessage('Onchari Group has more than five years of creative and digital work behind it, with experience across websites, visual content, campaigns, property marketing and brand communication.');
    } else if (lower.includes('founder') || lower.includes('owner') || lower.includes('anthony onchari')) {
      addChatMessage('Anthony Onchari is the founder and person behind Onchari Group. He brings together creative direction, digital execution and a business-first way of thinking to help clients turn ideas into something people can see and use.');
    } else if (lower.includes('price') || lower.includes('cost') || lower.includes('how much') || lower.includes('pricing') || lower.includes('rates') || lower.includes('packages')) {
      addChatMessage('Pricing depends on the project scope, such as the service, deliverables and level of production. I do not have a current price list to quote from, and I do not want to guess. Share what you need and Anthony’s team can recommend a suitable scope and provide a quote.');
      lastTopic = 'project scope and pricing';
    } else if (lower.includes('recommend') || lower.includes('suit my') || lower.includes('best service') || lower.includes('which service') || lower.includes('what service')) {
      if (lower.includes('property') || lower.includes('real estate') || lower.includes('listing')) {
        lastTopic = 'property marketing';
        addChatMessage('For a property or listing, start with property marketing: strong listing visuals and clear digital presentation. Photography can support that too. Are you promoting one property or building a real estate brand?');
      } else if (lower.includes('social') || lower.includes('content') || lower.includes('visibility') || lower.includes('audience')) {
        lastTopic = 'brand content';
        addChatMessage('If the goal is stronger visibility, a useful mix can be photography or short-form video, with design assets for campaigns. If people also need a place to learn more or enquire, pair that with a clear website. What are you promoting?');
      } else if (lower.includes('website') || lower.includes('online') || lower.includes('launch') || lower.includes('customers') || lower.includes('business')) {
        lastTopic = 'website design';
        addChatMessage('If customers need a clear place to understand your offer and contact you, a business website is a strong starting point. Photography, design or video can support it when the brand also needs stronger visuals. What does your business do, and what should people do next?');
      } else {
        lastTopic = 'choosing a service';
        addChatMessage('I can help narrow it down. Websites help explain an offer and guide enquiries; photography and video create visual content; design builds consistent brand assets; property marketing presents listings; and app development shapes focused mobile experiences. What are you trying to improve?');
      }
    } else if (lower.includes('sell') || lower.includes('pitch') || lower.includes('convince') || lower.includes('why should i choose')) {
      addChatMessage('Here is the honest pitch: Onchari Group helps your business look credible, sound clear and get remembered. Website? Tunai. Photos? Clean. Video? Story iko sawa. You bring the ambition; I will help connect you with Anthony and the team.');
      requestContactConsent();
    } else if (lower.includes('joke') || lower.includes('funny') || lower.includes('sheng') || lower.includes('swahili')) {
      addChatMessage('Sawa basi: a brand without a clear online presence is like a matatu without a route number, everyone is asking, “inaenda wapi?” Let me help give your business a direction people can actually follow.');
    } else if (lower.includes('trend') || lower.includes('trending') || lower.includes('viral')) {
      addChatMessage('I can borrow the Kenyan internet energy, but I will not pretend to know a live trend without checking it. The smarter move is content that feels current without becoming tomorrow’s “remember that?”');
    } else if (lastDestination && (lower.includes('take me there') || lower.includes('go there') || lower.includes('open it') || lower.includes('show me that page'))) {
      addChatMessage('Taking you there now.');
      window.setTimeout(() => { window.location.href = lastDestination; }, 450);
    } else if (lower.includes("don't know") || lower.includes('cannot know') || lower.includes('what do you not know') || lower.includes('what can you not do') || lower.includes('are you human')) {
      addChatMessage('I am not human, and I do not have feelings, private memories or automatic live access to news, weather, social feeds or the internet. I can still think with you, explain Onchari Group clearly, help shape ideas and say when I am unsure.');
    } else if (lower.includes('latest') || lower.includes('real time') || lower.includes('live news') || lower.includes('weather')) {
      addChatMessage('I cannot verify live information from inside this website. I would rather say that clearly than guess. For an Onchari project, though, I can help you plan, compare options and prepare the right questions.');
    } else if (lower.includes('quote')) {
      addChatMessage('Absolutely. I can help get the conversation started.');
      requestContactConsent();
    } else if ((lower.includes('website') || lower.includes('web design') || lower.includes('landing page')) && !lower.includes('find') && !lower.includes('where')) {
      lastTopic = 'website design';
      addChatMessage('For a website, I can help you think through the structure, visual direction, responsive build and the pages your customers need. A good starting point is your goal, audience and the action you want visitors to take.');
    } else if ((lower.includes('photo') || lower.includes('photography') || lower.includes('portrait')) && !lower.includes('find') && !lower.includes('where')) {
      lastTopic = 'photography';
      addChatMessage('Photography can cover portraits, personal brands, products, events and business spaces. I can help you plan natural, useful images for your website and social platforms.');
    } else if ((lower.includes('video') || lower.includes('film') || lower.includes('reel')) && !lower.includes('find') && !lower.includes('where')) {
      lastTopic = 'videography';
      addChatMessage('Onchari creates short-form videos, event coverage and brand stories. I can help shape the idea, then connect you with the team for capture and editing.');
    } else if ((lower.includes('property') || lower.includes('real estate') || lower.includes('house') || lower.includes('listing')) && !lower.includes('find') && !lower.includes('where')) {
      lastTopic = 'property marketing';
      addChatMessage('For property marketing, we combine strong visuals with clear digital presentation so a listing makes a better first impression and attracts serious attention.');
    } else if ((lower.includes('logo') || lower.includes('poster') || lower.includes('graphic') || lower.includes('branding')) && !lower.includes('find') && !lower.includes('where')) {
      lastTopic = 'graphic design';
      addChatMessage('Onchari design includes logos, posters, campaign graphics and practical brand direction. I can help you find a visual identity that feels consistent and easy to remember.');
    } else if ((lower.includes('app') || lower.includes('mobile') || lower.includes('chichi')) && !lower.includes('find') && !lower.includes('where')) {
      lastTopic = 'app development';
      addChatMessage('Onchari also works on focused mobile experiences. Chichi is one of the live app projects, built to keep favorite people just a tap away.');
    } else if (lower.includes('how') && (lower.includes('work') || lower.includes('process'))) {
      addChatMessage('The process is simple: share what you need, I help clarify the scope, then Anthony and the team recommend, build and refine the right direction with you.');
    } else if (lower.includes('find') || lower.includes('where can i') || (lower.includes('where') && !lower.includes('based') && !lower.includes('located')) || lower.includes('looking for') || lower.includes('which page') || lower.includes('navigate')) {
      if (lower.includes('about') || lower.includes('story') || lower.includes('anthony')) {
        lastDestination = 'about.html';
        addChatMessage('You can find the company story and Anthony’s background on the About page: about.html');
      } else if (lower.includes('work') || lower.includes('portfolio') || lower.includes('project')) {
        lastDestination = 'work.html';
        addChatMessage('You can find selected projects on the Work page: work.html');
      } else if (lower.includes('contact') || lower.includes('phone') || lower.includes('email') || lower.includes('quote')) {
        lastDestination = 'contact.html';
        addChatMessage('You can find the contact form and direct details on the Contact page: contact.html. You can also request a quote here and I will guide you.');
      } else if (lower.includes('website')) {
        lastDestination = 'service.html?service=website';
        addChatMessage('You can find the Website Design details here: service.html?service=website');
      } else if (lower.includes('photography') || lower.includes('photo')) {
        lastDestination = 'service.html?service=photography';
        addChatMessage('You can find the Photography details here: service.html?service=photography');
      } else if (lower.includes('video') || lower.includes('videography')) {
        lastDestination = 'service.html?service=videography';
        addChatMessage('You can find the Videography details here: service.html?service=videography');
      } else if (lower.includes('property') || lower.includes('real estate')) {
        lastDestination = 'service.html?service=property';
        addChatMessage('You can find the Property Marketing details here: service.html?service=property');
      } else {
        addChatMessage('I can help you find the About page, Work page, Contact page, quote flow, or a service page. What are you looking for?');
      }
    } else if (lower.includes('where') || lower.includes('location') || lower.includes('nairobi') || lower.includes('kenya')) {
      addChatMessage('Onchari Group is based in Utawala, Nairobi, Kenya, and the team can work with clients remotely too.');
    } else if (lower.includes('contact') || lower.includes('email') || lower.includes('phone') || lower.includes('reach')) {
      if (lower.includes('phone') || lower.includes('number')) {
        addChatMessage('Anthony’s number is +254 750 600 715. You can also email oncharigroup@gmail.com or send your brief through the Contact page.');
      } else {
        addChatMessage('You can reach Anthony and the team at oncharigroup@gmail.com or +254 750 600 715. You can also send your brief through the Contact page.');
      }
    } else if (lower.includes('social') || lower.includes('instagram') || lower.includes('facebook') || lower.includes('tiktok')) {
      addChatMessage('You can find Onchari Group on Facebook, Instagram and TikTok through the social icons in the footer.');
    } else if ((lower.includes('take me') || lower.includes('go to') || lower.includes('show me')) && (lower.includes('service') || lower.includes('offer') || lower.includes('work'))) {
      lastDestination = 'work.html';
      addChatMessage('Taking you to the Services page, also called Work. You can compare each service and open the one that fits your goal.');
      window.setTimeout(() => { window.location.href = lastDestination; }, 450);
    } else if (lower.includes('what you offer') || lower.includes('what do you offer') || lower.includes('services you offer')) {
      lastTopic = 'Onchari Group services';
      addChatMessage('Onchari Group offers website design, photography, videography, property marketing, app development, and poster, logo and graphic design. Tell me what you are trying to achieve and I will help narrow it down.');
    } else if (lower.includes('service') || lower.includes('help') || lower.includes('do you')) {
      addChatMessage('I can guide you through website design, photography, videography, property marketing, app development, and poster, logo and graphic design. What are you hoping to improve?');
    } else if (/\b(?:work|portfolio|example)\b/.test(lower)) {
      addChatMessage('You can explore our work from the Work page. If you share what you like, we can suggest an approach for your own project.');
    } else if (lower.includes("don't know") || lower.includes('dont know') || lower.includes('not sure') || lower.includes('no idea') || lower === 'idk') {
      addChatMessage('That is completely fine. You do not need to arrive with a perfect brief. You can tell me what feels stuck, and I will help you untangle it one small step at a time. Is it your website, visuals, content, or the direction of the business?');
    } else if (lower.includes('really') || lower.includes('are you sure') || lower.includes('seriously')) {
      addChatMessage('Really. No pressure and no mysterious agency vocabulary. Start with the messy version of the idea; I can help turn it into something clear.');
    } else if (lower.includes('who are you') || lower.includes('what can you do') || lower.includes('how can you help')) {
      addChatMessage('I am M100, the chatbot assistant for Onchari Group. I can answer questions about the company and its services, help shape a project brief, and guide you toward a quote.');
    } else if (lower.includes('thank') || lower.includes('thanks')) {
      addChatMessage('You are welcome. I am here whenever the idea is still half-formed and needs somewhere friendly to land.');
    } else if (lower.includes('how are you') || lower.includes('how is it going')) {
      addChatMessage('I am doing well and fully charged, which is more than I can say for some Nairobi Wi-Fi. What is on your mind?');
    } else if (lower.includes('brainstorm') || lower.includes('idea') || lower.includes('plan') || lower.includes('write') || lower.includes('copy')) {
      addChatMessage('I can help brainstorm, plan or shape the words. Give me the rough thought, the audience and the feeling you want, hata kama ni notes za haraka.');
    } else if (lower.includes('tell me more') || lower.includes('explain') || lower.includes('elaborate') || lower.includes('more about that')) {
      addChatMessage(`Sure. We were talking about ${lastTopic}. I can break down what it includes, suggest a practical starting point, or help you decide whether it fits your goal. Which direction would be most useful?`);
    } else if (lower === 'yes' || lower === 'yeah' || lower === 'okay' || lower === 'ok' || lower.includes('sounds good')) {
      addChatMessage(`Great. Let us keep it simple and build from ${lastTopic}. What would you like to figure out next?`);
    } else if (lower === 'no' || lower === 'nope' || lower.includes('not really')) {
      addChatMessage('No worries. We can change direction completely. What is actually on your mind?');
    } else if (lower.includes('what do you mean') || lower.includes('i do not understand') || lower.includes("i don't understand")) {
      addChatMessage('Fair question. I mean I can help turn a loose idea into a clear next step. You can explain it in your own words, even if it is rough.');
    } else if (lower.includes('bye') || lower.includes('goodbye') || lower.includes('talk later')) {
      addChatMessage('Alright, I will be here when you are ready. Keep the idea safe until then.');
    } else if (lower.includes('sad') || lower.includes('upset') || lower.includes('hurt') || lower.includes('bad day')) {
      addChatMessage('I am sorry you are feeling that way. You do not have to solve everything in one message. I can listen, help you sort the thought out, or simply stay with the conversation for a bit.');
    } else if (lower.includes('frustrat') || lower.includes('stuck') || lower.includes('confus') || lower.includes('overwhel')) {
      addChatMessage('That sounds frustrating, and I get why it feels heavy. Let us make it smaller: what is the one part that is bothering you most right now?');
    } else if (lower.includes('excited') || lower.includes('happy') || lower.includes('amazing') || lower.includes('love it')) {
      addChatMessage('I love that energy. Now we have something to work with. Tell me what you are excited about and I will help turn it into a clear next step.');
    } else if (lower.includes('worried') || lower.includes('scared') || lower.includes('nervous') || lower.includes('afraid')) {
      addChatMessage('It makes sense to feel unsure before starting something important. We can take it slowly, look at the options and choose the smallest sensible next move.');
    } else if (lower.includes('angry') || lower.includes('annoyed') || lower.includes('terrible')) {
      addChatMessage('I hear the frustration. You can say what went wrong plainly; I will not judge you, and I will help look for a practical way forward.');
    } else {
      const query = getKnowledgeSearchQuery(text);
      if (!supabaseConfigured || !query) {
        addChatMessage("I'm not sure about that one yet. Tell me a little more about what you mean, and I'll do my best.");
        return;
      }
      try {
        const { data, error } = await supabase.rpc('search_assistant_knowledge', {
          p_query: query,
          p_include_internal: false
        });
        if (error) {
          console.error('Could not search approved assistant knowledge.', error);
          addChatMessage("I'm having trouble with that question right now. Could you try again in a moment?");
          return;
        }
        const answer = buildKnowledgeAnswer(text, data || [], false);
        if (answer) {
          addChatMessage(answer);
          return;
        }
        const { error: gapError } = await supabase.rpc('submit_assistant_knowledge_gap', {
          p_question: text
        });
        if (gapError) console.error('Could not record an unanswered assistant topic.', gapError);
        addChatMessage("I don't know that one yet. Could you tell me a little more?");
      } catch (error) {
        console.error('Could not search approved assistant knowledge.', error);
        addChatMessage("I'm having trouble with that question right now. Could you try asking another way?");
      }
    }
  };

  const queueResponse = (text) => {
    const typing = document.createElement('p');
    typing.className = 'chat-message typing';
    typing.setAttribute('aria-label', 'Assistant is typing');
    typing.innerHTML = '<span></span><span></span><span></span>';
    chatMessages.appendChild(typing);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    window.setTimeout(() => {
      typing.remove();
      void respondTo(text).catch((error) => {
        console.error('Assistant response failed:', error);
        addChatMessage('I hit a problem while preparing that reply. Please try again; I will not guess at the answer.');
      });
    }, Math.min(1200, Math.max(500, text.length * 8)));
  };

  const queueStaticMessage = (text) => {
    const typing = document.createElement('p');
    typing.className = 'chat-message typing';
    typing.setAttribute('aria-label', 'Assistant is typing');
    typing.innerHTML = '<span></span><span></span><span></span>';
    chatMessages.appendChild(typing);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    window.setTimeout(() => {
      typing.remove();
      addChatMessage(text, 'assistant', false);
    }, Math.min(1200, Math.max(500, text.length * 8)));
  };

  const openChat = async (includeWelcome = true) => {
    chatPanel.classList.add('is-open');
    chatPanel.setAttribute('aria-hidden', 'false');
    chatLauncher.setAttribute('aria-expanded', 'true');
    document.body.classList.add('chat-open');
    (activeChatView === 'messages' ? supportMessageInput : chatInput).focus();
    updateChatViewport();
    if (includeWelcome && !chatMessages.children.length) {
      chatPromptBar.hidden = false;
      queueStaticMessage("Hi, I'm M100, the chatbot assistant for Onchari Group. What would you like to know?");
    }
  };
  const closeChat = () => {
    chatPanel.classList.remove('is-open');
    chatPanel.classList.remove('quote-mode');
    chatPanel.setAttribute('aria-hidden', 'true');
    chatLauncher.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('chat-open');
    document.body.classList.remove('chat-keyboard-open');
    document.body.classList.remove('quote-chat-open');
  };
  window.openQuoteChat = async () => {
    await visitorReady;
    chatMessages.innerHTML = '';
    chatPanel.classList.add('quote-mode');
    document.body.classList.add('quote-chat-open');
    openChat(false);
    addChatMessage('Absolutely, I can help you prepare a quote.');
    requestContactConsent();
  };
  chatLauncher.addEventListener('click', () => {
    if (unreadMessageCount) {
      setChatView('messages');
      openChat(false);
    } else {
      openChat();
    }
  });
  chatViewTabs.forEach((tab) => tab.addEventListener('click', () => setChatView(tab.dataset.chatView)));
  chatBackdrop.addEventListener('click', closeChat);
  chatClose.addEventListener('click', closeChat);
  chatPrompts.forEach((prompt) => prompt.addEventListener('click', () => { addChatMessage(prompt.dataset.chatPrompt, 'visitor'); queueResponse(prompt.dataset.chatPrompt); }));
  chatForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = chatInput.value.trim();
    if (!text) return;
    addChatMessage(text, 'visitor');
    chatInput.value = '';
    queueResponse(text);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeChat();
  });
  initializeSupportInbox();

  const openMailTo = (subject, body) => {
    const mailToLink = `mailto:oncharigroup@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.location.href = mailToLink;
  };

  const quickEmailForm = document.getElementById('quick-email-form');
  if (quickEmailForm) {
    quickEmailForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const textarea = quickEmailForm.querySelector('#quick-email-message');
      const message = textarea?.value.trim();
      if (!message) return;

      const submitButton = quickEmailForm.querySelector('button[type="submit"]');
      const emailBody = `Quick message:\n\n${message}`;

      if (!supabaseConfigured) {
        if (submitButton) {
          submitButton.disabled = true;
          submitButton.textContent = 'Opening email…';
        }
        openMailTo('Quick enquiry', emailBody);
        return;
      }

      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !session) {
        if (submitButton) {
          submitButton.disabled = true;
          submitButton.textContent = 'Opening email…';
        }
        openMailTo('Quick enquiry', emailBody);
        return;
      }

      if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = 'Sending…';
      }

      const { error } = await supabase.from('bookings').insert({
        owner_id: session.user.id,
        service: 'Quick enquiry',
        project_title: 'Quick enquiry',
        business: null,
        preferred_date: new Date().toISOString().slice(0, 10),
        preferred_time: 'Flexible',
        project_format: 'Quick enquiry',
        brief: message,
        contact_name: session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || 'Customer',
        contact_email: session.user.email || null,
        contact_phone: session.user.user_metadata?.phone || 'Not provided'
      });

      if (error) {
        if (submitButton) {
          submitButton.disabled = false;
          submitButton.textContent = 'Send via email';
        }
        openMailTo('Quick enquiry', emailBody);
        return;
      }

      if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = 'Sent';
      }

      textarea.value = '';
      textarea.placeholder = 'Your message has been sent to the admin portal.';
    });
  }

  const voiceMessageForm = document.getElementById('voice-message-form');
  if (voiceMessageForm) {
    const callbackPhone = document.getElementById('callback-phone');
    const voiceNoteMessage = document.getElementById('voice-note-message');
    const recordToggle = document.getElementById('voice-record-toggle');
    const stopButton = document.getElementById('voice-stop');
    const audioPreview = document.getElementById('voice-preview');
    const voiceSubmit = document.getElementById('voice-submit-button');
    const voiceStatus = document.getElementById('voice-status');

    let mediaRecorder = null;
    let audioChunks = [];
    let audioBlob = null;
    let stream = null;

    const setVoiceStatus = (message) => {
      if (voiceStatus) voiceStatus.textContent = message;
    };

    const resetVoiceState = () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
        stream = null;
      }
      if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
      mediaRecorder = null;
      recordToggle.hidden = false;
      stopButton.hidden = true;
    };

    recordToggle.addEventListener('click', async () => {
      const phoneValue = callbackPhone.value.trim();
      if (!phoneValue) {
        callbackPhone.focus();
        callbackPhone.reportValidity();
        setVoiceStatus('Please add the callback phone number before recording.');
        return;
      }

      if (!window.MediaRecorder) {
        setVoiceStatus('This browser does not support recording. Please use email or call us instead.');
        return;
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setVoiceStatus('This browser does not allow microphone access. Please use email or call us instead.');
        return;
      }

      try {
        setVoiceStatus('Microphone access granted. Recording in progress...');
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunks = [];
        mediaRecorder = new MediaRecorder(stream);
        mediaRecorder.ondataavailable = (event) => {
          if (event.data.size > 0) audioChunks.push(event.data);
        };
        mediaRecorder.onstop = () => {
          audioBlob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
          const url = URL.createObjectURL(audioBlob);
          audioPreview.src = url;
          audioPreview.hidden = false;
          voiceSubmit.disabled = false;
          recordToggle.hidden = false;
          stopButton.hidden = true;
          setVoiceStatus('Voice message ready. Review it and tap Send voice message.');
          resetVoiceState();
        };
        mediaRecorder.start();
        recordToggle.hidden = true;
        stopButton.hidden = false;
      } catch {
        setVoiceStatus('Microphone access is blocked. Please allow the mic and try again.');
      }
    });

    stopButton.addEventListener('click', () => {
      if (!mediaRecorder || mediaRecorder.state === 'inactive') return;
      setVoiceStatus('Stopping recording...');
      mediaRecorder.stop();
    });

    voiceMessageForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const phoneValue = callbackPhone.value.trim();
      const noteValue = voiceNoteMessage ? voiceNoteMessage.value.trim() : '';
      if (!phoneValue || !audioBlob) {
        if (!phoneValue) callbackPhone.focus();
        return;
      }

      if (!supabaseConfigured) {
        alert('The admin portal is not connected right now. Please use the email or phone contact instead.');
        return;
      }

      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !session) {
        showSignInModal();
        return;
      }

      voiceSubmit.disabled = true;
      voiceSubmit.textContent = 'Sending…';

      try {
        const path = `voicemail/${session.user.id}/${Date.now()}.webm`;
        const { error: uploadError } = await supabase.storage.from('customer-documents').upload(path, audioBlob, {
          contentType: 'audio/webm',
          upsert: false
        });

        if (uploadError) {
          throw uploadError;
        }

        const { data: signedUrlData, error: signedUrlError } = await supabase.storage.from('customer-documents').createSignedUrl(path, 3600);
        const signedUrl = signedUrlData?.signedUrl || '';
        if (signedUrlError) throw signedUrlError;

        const detailNote = [
          'Voice callback request',
          `Phone: ${phoneValue}`,
          noteValue ? `Note: ${noteValue}` : 'Note: Customer left a voice message for follow-up.',
          `Audio link: ${signedUrl || 'Not available yet.'}`
        ].join('\n');

        const { error: bookingError } = await supabase.from('bookings').insert({
          owner_id: session.user.id,
          service: 'Phone callback',
          project_title: 'Voice message request',
          business: 'Voice callback',
          preferred_date: new Date().toISOString().slice(0, 10),
          preferred_time: 'Flexible',
          project_format: 'Voice note',
          brief: detailNote,
          contact_name: session.user.user_metadata?.full_name || 'Voice request',
          contact_email: session.user.email || null,
          contact_phone: phoneValue,
          status: 'requested'
        });

        if (bookingError) throw bookingError;

        voiceSubmit.textContent = 'Sent to admin portal';
        voiceSubmit.disabled = true;
        callbackPhone.value = '';
        voiceNoteMessage.value = '';
        audioPreview.hidden = true;
        audioBlob = null;
        setVoiceStatus('Your voice message has been sent to the admin portal. They can review it and call you back.');
      } catch (error) {
        voiceSubmit.disabled = false;
        voiceSubmit.textContent = 'Send voice message';
        alert(`Could not send the voice message: ${error.message || 'Unknown error'}`);
      }
    });
  }

  const forms = document.querySelectorAll('form[data-form="quote"]');
  forms.forEach((form) => {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = form.querySelector('button[type="submit"]');
      const message = form.querySelector('.form-message');
      const name = form.querySelector('#name')?.value.trim();
      const service = form.querySelector('#service')?.value.trim();
      const company = form.querySelector('#company')?.value.trim();
      const budget = form.querySelector('#budget')?.value.trim();
      const details = form.querySelector('#message')?.value.trim();

      if (!name || !service || !details) {
        if (message) message.textContent = 'Please complete the required contact details before sending.';
        return;
      }

      const emailBody = [
        `Name: ${name}`,
        `Service: ${service}`,
        `Company: ${company || 'Not provided'}`,
        `Budget: ${budget || 'Not provided'}`,
        '',
        'Project details:',
        details
      ].join('\n');

      if (!supabaseConfigured) {
        if (button) {
          button.disabled = false;
          button.textContent = 'Send request';
        }
        if (message) {
          message.textContent = 'The admin portal is not configured right now. Please try again later or use the quick contact option below.';
        }
        return;
      }

      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !session) {
        if (button) {
          button.disabled = false;
          button.textContent = 'Send request';
        }
        if (message) {
          message.textContent = 'Please sign in before sending your request to the admin portal.';
        }
        return;
      }

      if (button) {
        button.disabled = true;
        button.textContent = 'Sending…';
      }

      const { error } = await supabase.from('bookings').insert({
        owner_id: session.user.id,
        service,
        project_title: company || name,
        business: company || null,
        preferred_date: new Date().toISOString().slice(0, 10),
        preferred_time: 'Flexible',
        project_format: budget || 'To be agreed',
        brief: `${details}\n\nBudget: ${budget || 'Not provided'}\nBusiness/brand: ${company || 'Not provided'}`,
        contact_name: name,
        contact_email: session.user.email || null,
        contact_phone: session.user.user_metadata?.phone || 'Not provided'
      });

      if (error) {
        if (button) {
          button.disabled = false;
          button.textContent = 'Send request';
        }
        if (message) {
          message.textContent = `Could not send to the admin portal: ${error.message}. Please try again in a moment.`;
        }
        return;
      }

      const successCard = form.parentElement?.querySelector('.contact-success');
      if (successCard) {
        form.hidden = true;
        successCard.hidden = false;
        successCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }

      if (button) {
        button.disabled = true;
        button.textContent = 'Request Sent';
      }

      if (message) {
        message.textContent = 'Thank you — your request has been sent to the admin portal and we will get back to you shortly.';
      }
    });
  });
});

if (new URLSearchParams(window.location.search).has('embed')) document.documentElement.classList.add('is-embed');


const SIGNIN_FLAG = 'og-signin-pending';
const hasStoredSession = () => Object.keys(localStorage).some((key) => key.startsWith('sb-') && key.endsWith('-auth-token'));

const openAuthModal = (bodyHtml) => {
  document.querySelector('.auth-modal')?.remove();
  const modal = document.createElement('div');
  modal.className = 'auth-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.innerHTML = `<div class="auth-modal-card"><button class="auth-modal-close" type="button" aria-label="Close">&times;</button><img class="auth-modal-logo" src="${chatLogoUrl}" alt="Onchari Group" width="76" height="76" />${bodyHtml}</div>`;
  const close = () => { modal.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (event) => { if (event.key === 'Escape') close(); };
  modal.addEventListener('click', (event) => { if (event.target === modal || event.target.closest('.auth-modal-close')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(modal);
  return { modal, close };
};

const showSignInModal = ({
  title = 'Welcome to Onchari Group',
  message = 'Sign in with Google to follow your bookings, messages and project files in one place.',
  afterSignIn = '',
  statusMessage = ''
} = {}) => {
  const { modal } = openAuthModal(`<h2 class="auth-modal-title"></h2><p class="auth-modal-copy"></p><button class="button-ghost google-sign-in" type="button"><span aria-hidden="true">G</span> Continue with Google</button><p class="auth-modal-status form-message" role="status" aria-live="polite"></p>`);
  modal.querySelector('.auth-modal-title').textContent = title;
  modal.querySelector('.auth-modal-copy').textContent = message;
  modal.querySelector('.auth-modal-close').focus();
  const status = modal.querySelector('.auth-modal-status');
  status.textContent = statusMessage;
  modal.querySelector('.google-sign-in').addEventListener('click', async () => {
    status.textContent = 'Opening Google…';
    try {
      const { supabase, supabaseConfigured } = await import('./supabase-client.js');
      if (!supabaseConfigured) { status.textContent = 'Sign-in is not available right now.'; return; }
      sessionStorage.setItem(SIGNIN_FLAG, '1');
      if (afterSignIn) sessionStorage.setItem('og-after-signin', afterSignIn);
      const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}${window.location.pathname}` } });
      if (error) {
        sessionStorage.removeItem(SIGNIN_FLAG);
        sessionStorage.removeItem('og-after-signin');
        status.textContent = error.message;
      }
    } catch {
      sessionStorage.removeItem(SIGNIN_FLAG);
      sessionStorage.removeItem('og-after-signin');
      status.textContent = 'Something went wrong. Please try again.';
    }
  });
};

document.addEventListener('click', (event) => {
  if (event.target.closest('#google-sign-in')) sessionStorage.setItem(SIGNIN_FLAG, '1');
});

const showWelcomeModal = async () => {
  if (!sessionStorage.getItem(SIGNIN_FLAG)) return;
  const { supabase, supabaseConfigured } = await import('./supabase-client.js');
  if (!supabaseConfigured) return;
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    console.error('Could not confirm sign-in after the Google redirect.', error);
    sessionStorage.removeItem(SIGNIN_FLAG);
    sessionStorage.removeItem('og-after-signin');
    return;
  }
  sessionStorage.removeItem(SIGNIN_FLAG);
  const afterSignIn = sessionStorage.getItem('og-after-signin');
  const user = data.session?.user;
  if (!user) {
    sessionStorage.removeItem('og-after-signin');
    return;
  }
  const safeChristmasReturnPath = getChristmasReturnPath(afterSignIn);
  if (safeChristmasReturnPath) {
    sessionStorage.removeItem('og-after-signin');
    const destination = new URL(safeChristmasReturnPath, window.location.origin);
    if (`${window.location.pathname}${window.location.search}` !== `${destination.pathname}${destination.search}`) {
      window.location.replace(destination.href);
    }
    return;
  }
  sessionStorage.removeItem('og-after-signin');
  const fullName = user.user_metadata?.full_name || user.user_metadata?.name || '';
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();
  if (profileError) console.error('Could not verify access for the signed-in profile.', profileError);
  const hasAdminAccess = !profileError && ['staff', 'owner'].includes(profile?.role);
  const welcomeCopy = hasAdminAccess
    ? 'Your account has admin access. Open the workspace to manage Onchari Group.'
    : 'We’re taking you to your profile next. Add your phone number there so we can reach you about your projects.';
  const welcomeLink = hasAdminAccess
    ? '<a class="button" href="admin.html">Open admin workspace</a>'
    : '<a class="button" href="account.html#profile-card">Continue to profile</a>';
  const { modal } = openAuthModal(`<h2 class="auth-welcome-title"></h2><p>${welcomeCopy}</p><div class="auth-modal-actions">${welcomeLink}</div>`);
  modal.querySelector('.auth-welcome-title').textContent = `Hello, ${fullName.split(' ')[0] || 'there'}!`;
};

showWelcomeModal();

const showLoggedInChip = async () => {
  if (!hasStoredSession()) return;
  const actions = document.querySelector('.nav-actions');
  if (!actions) return;
  const { supabase, supabaseConfigured } = await import('./supabase-client.js');
  if (!supabaseConfigured) return;
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) return;
  const { data: profile } = await supabase.from('profiles').select('display_name, username, avatar_path, country, phone').eq('id', user.id).maybeSingle();
  if (!profile?.country
    && !['account', 'contact'].includes(document.body.dataset.page)
    && sessionStorage.getItem('og-open-customer-messages') !== '1'
    && !sessionStorage.getItem('og-country-prompted')) {
    sessionStorage.setItem('og-country-prompted', '1');
    window.location.href = 'account.html';
    return;
  }
  const { countryFlag, countryName } = await import('./countries.js');
  const name = profile?.display_name || user.user_metadata?.full_name || user.email || 'Account';
  const avatar = profile?.avatar_path
    ? supabase.storage.from('avatars').getPublicUrl(profile.avatar_path).data.publicUrl
    : user.user_metadata?.avatar_url;
  const chip = document.createElement('a');
  chip.className = 'user-chip';
  chip.href = 'account.html';
  chip.title = `Logged in as ${profile?.username ? `@${profile.username}` : name}`;
  const avatarWrap = document.createElement('span');
  avatarWrap.className = 'user-chip-avatar-wrap';
  const image = document.createElement(avatar ? 'img' : 'span');
  image.className = 'user-chip-avatar';
  if (avatar) { image.src = avatar; image.alt = ''; } else image.textContent = name.charAt(0).toUpperCase();
  avatarWrap.appendChild(image);
  if (profile?.country) {
    const flag = document.createElement('span');
    flag.className = 'user-chip-flag';
    flag.textContent = countryFlag(profile.country);
    flag.title = countryName(profile.country);
    avatarWrap.appendChild(flag);
  }
  const label = document.createElement('span');
  label.className = 'user-chip-label';
  label.textContent = name.split(' ')[0];
  chip.append(avatarWrap, label);
  if (profile?.phone) {
    const tick = document.createElement('span');
    tick.className = 'verified-tick';
    tick.textContent = '✓';
    tick.title = 'Phone number added';
    chip.append(tick);
  }
  actions.prepend(chip);
};

showLoggedInChip();

const openLightbox = (startIndex) => {
  let index = startIndex;
  const box = document.createElement('div');
  box.className = 'photo-lightbox';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Photo viewer');
  box.innerHTML = '<button class="photo-lightbox-close" type="button" aria-label="Close photo">&times;</button><button class="photo-lightbox-nav photo-lightbox-prev" type="button" aria-label="Previous photo">&#8249;</button><img class="photo-lightbox-image" alt="" /><button class="photo-lightbox-nav photo-lightbox-next" type="button" aria-label="Next photo">&#8250;</button><span class="photo-lightbox-count"></span>';
  const image = box.querySelector('.photo-lightbox-image');
  const count = box.querySelector('.photo-lightbox-count');
  const show = (next) => {
    index = (next + photoUrls.length) % photoUrls.length;
    image.src = photoUrls[index];
    image.alt = `Onchari Group photography ${index + 1}`;
    count.textContent = `${index + 1} / ${photoUrls.length}`;
    new Image().src = photoUrls[(index + 1) % photoUrls.length];
  };
  const close = () => { box.remove(); window.removeEventListener('keydown', onKey, true); };
  const onKey = (event) => {
    if (!['Escape', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.stopPropagation();
    if (event.key === 'Escape') close();
    else show(index + (event.key === 'ArrowRight' ? 1 : -1));
  };
  let touchX = null;
  box.addEventListener('touchstart', (event) => { touchX = event.touches[0].clientX; }, { passive: true });
  box.addEventListener('touchend', (event) => {
    if (touchX === null) return;
    const delta = event.changedTouches[0].clientX - touchX;
    touchX = null;
    if (Math.abs(delta) > 50) show(index + (delta < 0 ? 1 : -1));
  });
  box.addEventListener('click', (event) => {
    if (event.target === box || event.target.closest('.photo-lightbox-close')) close();
    else if (event.target.closest('.photo-lightbox-prev')) show(index - 1);
    else if (event.target.closest('.photo-lightbox-next')) show(index + 1);
  });
  window.addEventListener('keydown', onKey, true);
  document.body.appendChild(box);
  show(startIndex);
};

document.addEventListener('click', (event) => {
  const photo = event.target.closest('.service-photo-gallery img');
  if (photo) openLightbox([...photo.parentElement.children].indexOf(photo));
});
