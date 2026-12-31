import { supabase, supabaseConfigured } from './supabase-client.js';
import { sanitizeRasterImage } from './lib/image-upload.js';
import { countryFlag, countryList, countryName, normalizeCountryCode } from './countries.js';

document.addEventListener('DOMContentLoaded', () => {
  const setupNotice = document.getElementById('account-setup-notice');
  const accountLoading = document.getElementById('account-loading');
  const authPanel = document.getElementById('account-auth-panel');
  const dashboard = document.getElementById('account-dashboard');
  const authStatus = document.getElementById('account-auth-status');
  const dashboardStatus = document.getElementById('account-dashboard-status');
  const pushToggle = document.getElementById('account-push-toggle');
  const pushStatus = document.getElementById('account-push-status');
  const profilePhoneInput = document.getElementById('profile-phone');
  const phoneSetupRequested = window.location.hash === '#profile-card';
  let phoneSetupFocusPending = phoneSetupRequested;
  const bookingsContainer = document.getElementById('account-bookings');
  const conversation = document.getElementById('account-conversation');
  const conversationMessages = document.getElementById('conversation-messages');
  const conversationForm = document.getElementById('conversation-form');
  const conversationInput = document.getElementById('conversation-message');
  const staffLink = document.getElementById('staff-workspace-link');
  const accountToolbar = document.querySelector('.account-toolbar');
  const accountToolbarSlot = document.querySelector('.account-toolbar-slot');
  const siteHeader = document.querySelector('.site-header');
  const headerActions = siteHeader.querySelector('.nav-actions');
  const mobileToggle = headerActions.querySelector('.mobile-toggle');
  let session = null;
  let pushEnabled = false;
  let pushPublicKey = '';
  let activeBooking = null;
  let messageChannel = null;
  let toolbarDocked = false;
  let toolbarScrollFrame = 0;

  const moveAccountToolbar = (dock) => {
    if (dock === toolbarDocked) return;
    if (dock) {
      accountToolbarSlot.style.height = `${accountToolbar.getBoundingClientRect().height}px`;
      headerActions.insertBefore(accountToolbar, mobileToggle);
      siteHeader.classList.add('account-toolbar-docked');
      accountToolbar.classList.add('is-header-docked');
    } else {
      accountToolbarSlot.appendChild(accountToolbar);
      accountToolbar.classList.remove('is-header-docked');
      siteHeader.classList.remove('account-toolbar-docked');
      accountToolbarSlot.style.height = '';
    }
    toolbarDocked = dock;
  };

  window.addEventListener('scroll', () => {
    if (toolbarScrollFrame) return;
    toolbarScrollFrame = window.requestAnimationFrame(() => {
      toolbarScrollFrame = 0;
      if (!dashboard.hidden) moveAccountToolbar(window.scrollY > (toolbarDocked ? 8 : 24));
    });
  }, { passive: true });

  const setStatus = (element, message, isError = false) => {
    element.textContent = message;
    element.classList.toggle('is-error', isError);
  };

  const base64UrlToBytes = (value) => {
    const padding = '='.repeat((4 - value.length % 4) % 4);
    const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
  };

  const refreshPushSettings = async () => {
    const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    pushToggle.hidden = !supported;
    if (!supported || !session?.user) return;
    pushToggle.disabled = true;
    const [{ data, error }, { data: config, error: configError }] = await Promise.all([
      supabase.from('push_subscriptions').select('endpoint').eq('user_id', session.user.id),
      supabase.functions.invoke('push-notifications', { body: { action: 'config' } })
    ]);
    if (error) {
      setStatus(pushStatus, `Could not load notification settings: ${error.message}`, true);
      return;
    }
    if (configError || typeof config?.publicKey !== 'string' || !config.publicKey) {
      pushPublicKey = '';
      setStatus(pushStatus, configError?.message || 'Push notifications are not configured on the server yet.', true);
      return;
    }
    pushPublicKey = config.publicKey;
    try {
      const registration = await navigator.serviceWorker.getRegistration('/');
      const subscription = registration ? await registration.pushManager.getSubscription() : null;
      pushEnabled = Boolean(subscription && data?.some((item) => item.endpoint === subscription.endpoint));
    } catch (error) {
      setStatus(pushStatus, error instanceof Error ? error.message : 'Could not check this device’s notification status.', true);
      return;
    }
    pushToggle.disabled = false;
    pushToggle.textContent = pushEnabled ? 'Turn off notifications' : 'Enable notifications';
    setStatus(pushStatus, pushEnabled
      ? 'Notifications are enabled for this account on this device.'
      : 'Notifications are off. Enabling them will ask your browser for permission.');
  };

  pushToggle.addEventListener('click', async () => {
    if (!session?.user) return;
    pushToggle.disabled = true;
    try {
      if (!pushEnabled) {
        if (!pushPublicKey) throw new Error('Push notifications are not configured on the server yet.');
        if (Notification.permission === 'denied') {
          throw new Error('Notifications are blocked by your browser. Change this site’s notification permission in your browser settings first.');
        }
        const permission = Notification.permission === 'granted'
          ? 'granted'
          : await Notification.requestPermission();
        if (permission !== 'granted') throw new Error('Notification permission was not granted.');
      }

      const registration = await navigator.serviceWorker.getRegistration('/');
      const existingSubscription = registration ? await registration.pushManager.getSubscription() : null;
      if (pushEnabled) {
        const endpoint = existingSubscription?.endpoint;
        if (!endpoint) throw new Error('This device subscription is missing. Refresh the page and try again.');
        const { error } = await supabase
          .from('push_subscriptions')
          .delete()
          .eq('user_id', session.user.id)
          .eq('endpoint', endpoint);
        if (error) throw error;
        pushEnabled = false;
        pushToggle.textContent = 'Enable notifications';
        await existingSubscription.unsubscribe();
        setStatus(pushStatus, 'Notifications are off on this device.');
        return;
      }

      const serviceWorker = registration || await navigator.serviceWorker.register('/sw.js');
      const subscription = existingSubscription || await serviceWorker.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: base64UrlToBytes(pushPublicKey)
      });
      const json = subscription.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error('The browser returned an incomplete notification subscription.');
      }
      const { error } = await supabase.from('push_subscriptions').upsert({
        user_id: session.user.id,
        endpoint: json.endpoint,
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
        updated_at: new Date().toISOString()
      }, { onConflict: 'endpoint' });
      if (error) {
        await subscription.unsubscribe();
        throw error;
      }
      pushEnabled = true;
      pushToggle.textContent = 'Turn off notifications';
      setStatus(pushStatus, 'Notifications enabled on this device.');
    } catch (error) {
      setStatus(pushStatus, error instanceof Error ? error.message : 'Could not update notification settings.', true);
    } finally {
      pushToggle.disabled = false;
    }
  });

  const addText = (parent, tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    element.textContent = text;
    parent.appendChild(element);
    return element;
  };

  const addEmptyState = (parent, { title, description, href, action }) => {
    const state = document.createElement('div');
    state.className = 'account-empty-state';
    const copy = document.createElement('div');
    copy.className = 'account-empty-state-copy';
    addText(copy, 'h3', '', title);
    addText(copy, 'p', '', description);
    state.appendChild(copy);
    if (href && action) {
      const link = document.createElement('a');
      link.className = 'account-empty-state-action';
      link.href = href;
      link.textContent = action;
      state.appendChild(link);
    }
    parent.appendChild(state);
  };

  const formatDate = (value) => value
    ? new Intl.DateTimeFormat('en-KE', { dateStyle: 'medium' }).format(new Date(`${value.slice(0, 10)}T12:00:00`))
    : 'Date to be agreed';

  const formatAmount = (amount, currency) => new Intl.NumberFormat('en-KE', {
    style: 'currency',
    currency: currency || 'KES',
    maximumFractionDigits: 0
  }).format(amount);

  const createFileLink = async (bucket, path, label) => {
    const link = document.createElement('a');
    link.className = 'account-file-link';
    link.textContent = 'Preparing secure file link…';
    link.setAttribute('aria-disabled', 'true');
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 300, { download: label });
    if (error) {
      link.textContent = `File unavailable: ${label}`;
      return link;
    }
    link.href = data.signedUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = label;
    link.removeAttribute('aria-disabled');
    return link;
  };

  const renderDocuments = async (booking, card) => {
    const heading = addText(card, 'h4', 'account-subheading', 'Documents and files');
    const list = document.createElement('div');
    list.className = 'account-file-list';
    card.append(heading, list);

    (booking.documents || []).forEach((documentRecord) => {
      const row = document.createElement('div');
      row.className = 'account-file-row';
      const label = `${documentRecord.doc_type === 'estimate' ? 'Estimated quote' : documentRecord.doc_type === 'receipt' ? 'Receipt' : 'Invoice'} · ${formatAmount(documentRecord.amount, documentRecord.currency)} · ${documentRecord.status.replaceAll('_', ' ')}`;
      addText(row, 'span', '', label);
      if (documentRecord.file_path) {
        createFileLink('customer-documents', documentRecord.file_path, 'Download PDF').then((link) => row.appendChild(link));
      } else {
        addText(row, 'span', 'account-file-pending', 'PDF being prepared');
      }
      if (documentRecord.doc_type === 'estimate' && documentRecord.status === 'issued') {
        const accept = document.createElement('button');
        accept.type = 'button';
        accept.className = 'text-action';
        accept.textContent = 'Accept estimate';
        accept.addEventListener('click', async () => {
          accept.disabled = true;
          const { error } = await supabase.rpc('accept_estimate', { p_document_id: documentRecord.id });
          if (error) {
            setStatus(dashboardStatus, error.message, true);
            accept.disabled = false;
            return;
          }
          setStatus(dashboardStatus, 'Estimate accepted. The team can now prepare your invoice.');
          await loadBookings();
        });
        row.appendChild(accept);
      }
      list.appendChild(row);
    });

    (booking.deliverables || []).forEach((file) => {
      const row = document.createElement('div');
      row.className = 'account-file-row';
      const label = file.description ? `${file.title} · ${file.description}` : file.title;
      addText(row, 'span', '', label);
      createFileLink('customer-deliverables', file.file_path, 'Download file').then((link) => row.appendChild(link));
      list.appendChild(row);
    });

    if (!(booking.documents || []).length && !(booking.deliverables || []).length) {
      addText(list, 'p', 'account-empty-note', 'Quotes, invoices, receipts and deliverables will appear here as your project moves forward.');
    }
  };

  const profileImageUrl = (path) => path ? supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl : '';
  const initialsAvatar = (name) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='96' height='96'><rect width='96' height='96' fill='#0f6b5c'/><text x='48' y='62' font-size='42' text-anchor='middle' fill='#fff' font-family='sans-serif'>${(name || '?').trim().charAt(0).toUpperCase().replace(/[^A-Z0-9]/gi, '?')}</text></svg>`)}`;
  const preloadProfileImage = (src) => new Promise((resolve) => {
    const image = new Image();
    let settled = false;
    const finish = (loaded) => {
      if (settled) return;
      settled = true;
      resolve(loaded);
    };
    const decode = () => {
      if (typeof image.decode !== 'function') {
        finish(image.naturalWidth > 0);
        return;
      }
      image.decode().then(() => finish(true), () => finish(false));
    };
    image.onload = decode;
    image.onerror = () => finish(false);
    image.decoding = 'async';
    image.src = src;
    if (image.complete) decode();
  });

  const attachReceipt = (booking, card) => {
    const receipt = (booking.documents || []).find((d) => d.doc_type === 'receipt' && d.file_path);
    if (receipt) createFileLink('customer-documents', receipt.file_path, 'Download receipt').then((link) => card.appendChild(link));
  };

  const renderPurchases = (bookings) => {
    const container = document.getElementById('account-purchases');
    container.replaceChildren();
    const paid = bookings.filter((b) => (b.documents || []).some((d) => d.doc_type === 'invoice' && d.status === 'paid'));
    if (!paid.length) {
      addEmptyState(container, {
        title: 'No payments yet',
        description: 'Once a payment is confirmed, the receipt will be listed here.'
      });
      return;
    }
    paid.forEach((booking) => {
      const invoice = booking.documents.find((d) => d.doc_type === 'invoice' && d.status === 'paid');
      const card = document.createElement('article');
      card.className = 'account-booking-card';
      const top = document.createElement('div');
      top.className = 'account-booking-topline';
      addText(top, 'h4', '', booking.project_title || booking.service);
      addText(top, 'span', 'booking-status-pill', 'paid');
      card.appendChild(top);
      addText(card, 'p', 'account-booking-meta', `${booking.reference} · ${formatAmount(invoice.amount, invoice.currency)}${invoice.paid_at ? ` · ${formatDate(invoice.paid_at)}` : ''}`);
      attachReceipt(booking, card);
      container.appendChild(card);
    });
  };

  const renderSaved = async () => {
    const container = document.getElementById('account-saved');
    container.replaceChildren();
    const { data, error } = await supabase.from('saved_items').select('id, service, project_title, created_at').eq('owner_id', session.user.id).order('created_at', { ascending: false });
    if (error) {
      addText(container, 'p', 'account-empty-note', `Could not load saved items: ${error.message}`);
      return;
    }
    if (!data.length) {
      document.getElementById('stat-saved').textContent = '0';
      document.getElementById('profile-stat-saved').textContent = '0';
      addEmptyState(container, {
        title: 'No saved requests yet',
        description: 'Save a service or request while browsing and it will show up here.'
      });
      return;
    }
    document.getElementById('stat-saved').textContent = String(data.length);
    document.getElementById('profile-stat-saved').textContent = String(data.length);
    data.forEach((item) => {
      const card = document.createElement('article');
      card.className = 'account-booking-card';
      addText(card, 'h4', '', item.project_title || item.service);
      addText(card, 'p', 'account-booking-meta', `${item.service} · saved ${formatDate(item.created_at)}`);
      const open = document.createElement('a');
      open.className = 'button-ghost account-message-button';
      open.href = `booking.html?draft=${encodeURIComponent(item.id)}`;
      open.textContent = 'Continue booking';
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'text-action';
      remove.textContent = 'Remove';
      remove.addEventListener('click', async () => {
        remove.disabled = true;
        const { error: deleteError } = await supabase.from('saved_items').delete().eq('id', item.id);
        if (deleteError) setStatus(dashboardStatus, deleteError.message, true);
        await renderSaved();
      });
      card.append(open, remove);
      container.appendChild(card);
    });
  };

  const renderChristmasGifts = async () => {
    const container = document.getElementById('account-christmas-gifts');
    container.replaceChildren();
    const { data, error } = await supabase
      .from('christmas_gifts')
      .select('share_id, recipient_name, created_at')
      .eq('owner_id', session.user.id)
      .order('created_at', { ascending: false });
    if (error) {
      addText(container, 'p', 'account-empty-note', `Could not load poster history: ${error.message}. Run the Christmas poster migration in Supabase.`);
      return;
    }
    if (!data.length) {
      addEmptyState(container, {
        title: 'No Christmas posters yet',
        description: 'Posters you create for friends and family will be saved here.',
        href: 'christmas.html?create=1',
        action: 'Create a Christmas poster'
      });
      return;
    }
    data.forEach((gift) => {
      const card = document.createElement('article');
      card.className = 'account-booking-card account-christmas-card';
      addText(card, 'h4', '', `For ${gift.recipient_name}`);
      addText(card, 'p', 'account-booking-meta', `Created ${formatDate(gift.created_at)}`);
      const open = document.createElement('a');
      open.className = 'button-ghost account-message-button';
      open.href = `christmas.html?gift=${encodeURIComponent(gift.share_id)}`;
      open.textContent = 'View poster';
      card.appendChild(open);
      container.appendChild(card);
    });
  };

  const renderBookings = async () => {
    const run = renderRun;
    bookingsContainer.replaceChildren();
    setStatus(dashboardStatus, 'Loading your projects…');
    const { data, error } = await supabase
      .from('bookings')
      .select('id, reference, service, project_title, preferred_date, preferred_time, project_format, brief, status, created_at, documents(id, doc_number, doc_type, status, amount, currency, due_at, file_path, issued_at, paid_at), deliverables(id, title, description, file_path, created_at)')
      .eq('owner_id', session.user.id)
      .order('created_at', { ascending: false });

    if (error) {
      setStatus(dashboardStatus, `Could not load your project history: ${error.message}`, true);
      return;
    }
    setStatus(dashboardStatus, '');
    renderPurchases(data);
    const paidInvoices = data.flatMap((b) => b.documents || []).filter((d) => d.doc_type === 'invoice' && d.status === 'paid');
    document.getElementById('stat-bookings').textContent = String(data.length);
    document.getElementById('stat-purchases').textContent = String(paidInvoices.length);
    document.getElementById('stat-spent').textContent = formatAmount(paidInvoices.reduce((sum, d) => sum + Number(d.amount), 0), 'KES');
    document.getElementById('profile-stat-projects').textContent = String(data.length);
    document.getElementById('profile-stat-payments').textContent = String(paidInvoices.length);
    if (!data.length) {
      addEmptyState(bookingsContainer, {
        title: 'No projects yet',
        description: 'Booked work and its updates will show up here.',
        href: 'booking.html',
        action: 'Start a project'
      });
      return;
    }

    for (const booking of data) {
      if (run !== renderRun) return;
      const card = document.createElement('article');
      card.className = 'account-booking-card';
      const top = document.createElement('div');
      top.className = 'account-booking-topline';
      const title = booking.project_title || booking.service;
      addText(top, 'h4', '', title);
      addText(top, 'span', 'booking-status-pill', booking.status.replaceAll('_', ' '));
      card.appendChild(top);
      addText(card, 'p', 'account-booking-meta', `${booking.reference} · ${booking.service} · ${formatDate(booking.preferred_date)} · ${booking.preferred_time}`);
      addText(card, 'p', 'account-booking-brief', booking.brief);
      await renderDocuments(booking, card);

      const messageButton = document.createElement('button');
      messageButton.type = 'button';
      messageButton.className = 'button-ghost account-message-button';
      messageButton.textContent = 'Open project conversation';
      messageButton.addEventListener('click', () => openConversation(booking));
      card.appendChild(messageButton);
      if (run !== renderRun) return;
      bookingsContainer.appendChild(card);
    }
  };

  const renderMessages = async () => {
    if (!activeBooking) return;
    const { data, error } = await supabase
      .from('booking_messages')
      .select('id, sender_id, sender_role, body, created_at')
      .eq('booking_id', activeBooking.id)
      .order('created_at', { ascending: true });
    conversationMessages.replaceChildren();
    if (error) {
      addText(conversationMessages, 'p', 'account-empty-note', `Messages could not be loaded: ${error.message}`);
      return;
    }
    if (!data.length) addText(conversationMessages, 'p', 'account-empty-note', 'No messages yet. Send a note to the Onchari team to start the conversation.');
    data.forEach((message) => {
      const item = document.createElement('article');
      item.className = `conversation-message ${message.sender_role === 'staff' ? 'from-staff' : 'from-customer'}`;
      addText(item, 'span', 'conversation-sender', message.sender_role === 'staff' ? 'Onchari Group' : 'You');
      addText(item, 'p', '', message.body);
      addText(item, 'time', '', new Intl.DateTimeFormat('en-KE', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(message.created_at)));
      conversationMessages.appendChild(item);
    });
    conversationMessages.scrollTop = conversationMessages.scrollHeight;
  };

  const openConversation = async (booking) => {
    activeBooking = booking;
    conversation.hidden = false;
    document.getElementById('conversation-title').textContent = booking.project_title || booking.service;
    if (messageChannel) await supabase.removeChannel(messageChannel);
    await renderMessages();
    messageChannel = supabase.channel(`customer-messages-${booking.id}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'booking_messages', filter: `booking_id=eq.${booking.id}`
      }, renderMessages)
      .subscribe();
    conversation.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  let renderRun = 0;
  let editingProfile = false;
  const renderSession = async (currentSession) => {
    const run = ++renderRun;
    session = currentSession;
    const signedIn = Boolean(session?.user);
    authPanel.hidden = signedIn;
    accountLoading.hidden = !signedIn;
    document.body.classList.toggle('account-auth-active', !signedIn);
    dashboard.hidden = true;
    if (!signedIn) {
      accountLoading.hidden = true;
      pushToggle.hidden = true;
      pushEnabled = false;
      pushPublicKey = '';
      setStatus(pushStatus, '');
      if (messageChannel) await supabase.removeChannel(messageChannel);
      messageChannel = null;
      return;
    }

    const user = session.user;
    const profileColumns = 'display_name, role, phone, username, avatar_path, country';
    let coverPhotoAvailable = true;
    let { data: profile, error: profileError } = await supabase.from('profiles').select(`${profileColumns}, cover_path`).eq('id', user.id).maybeSingle();
    if (profileError?.code === '42703' && profileError.message.includes('profiles.cover_path')) {
      const fallback = await supabase.from('profiles').select(profileColumns).eq('id', user.id).maybeSingle();
      profile = fallback.data;
      profileError = fallback.error;
      coverPhotoAvailable = false;
    }
    if (profileError) {
      if (run !== renderRun) return;
      accountLoading.hidden = true;
      dashboard.hidden = false;
      await refreshPushSettings();
      if (run !== renderRun) return;
      setStatus(dashboardStatus, `Could not load your account profile: ${profileError.message}`, true);
      return;
    }
    document.getElementById('profile-cover-label').hidden = !coverPhotoAvailable;
    document.getElementById('profile-cover-input').disabled = !coverPhotoAvailable;
    document.getElementById('profile-cover-notice').hidden = coverPhotoAvailable;
    const countrySelect = document.getElementById('profile-country');
    if (countrySelect.options.length < 2) {
      countryList().forEach(({ code, name }) => countrySelect.add(new Option(`${countryFlag(code)} ${name}`, code)));
    }
    const profileCountry = normalizeCountryCode(profile?.country);
    countrySelect.value = profileCountry;
    const flag = document.getElementById('profile-flag');
    flag.hidden = !profileCountry;
    flag.textContent = countryFlag(profileCountry);
    flag.title = countryName(profileCountry);
    if (!profileCountry) setStatus(document.getElementById('profile-status'), 'Please select your country to continue.', true);
    const shownName = profile?.display_name || user.user_metadata?.full_name || user.email || 'there';
    document.getElementById('profile-name').value = profile?.display_name || user.user_metadata?.full_name || '';
    document.getElementById('profile-username').value = profile?.username || '';
    profilePhoneInput.value = profile?.phone || '';
    document.getElementById('profile-email').value = user.email || '';
    const preferredAvatar = profileImageUrl(profile?.avatar_path) || user.user_metadata?.avatar_url || '';
    const coverImageUrl = profileImageUrl(profile?.cover_path);
    const [avatarLoaded, coverImageLoaded] = await Promise.all([
      preferredAvatar ? preloadProfileImage(preferredAvatar) : Promise.resolve(false),
      coverImageUrl ? preloadProfileImage(coverImageUrl) : Promise.resolve(false)
    ]);
    if (run !== renderRun) return;
    const shownAvatar = avatarLoaded ? preferredAvatar : initialsAvatar(shownName);
    document.getElementById('profile-avatar').src = shownAvatar;
    document.getElementById('account-toolbar-avatar').src = shownAvatar;
    document.getElementById('account-toolbar-name').textContent = shownName.split(' ')[0];
    const toolbarProfile = document.getElementById('account-toolbar-profile');
    toolbarProfile.setAttribute('aria-label', `${shownName}'s account`);
    toolbarProfile.title = `Open ${shownName}'s account`;
    const toolbarFlag = document.getElementById('account-toolbar-flag');
    toolbarFlag.hidden = !profile?.country;
    toolbarFlag.textContent = countryFlag(profile?.country);
    toolbarFlag.title = countryName(profile?.country);
    document.getElementById('account-toolbar-verified').hidden = !profile?.phone;
    staffLink.hidden = !['staff', 'owner'].includes(profile?.role);

    const complete = Boolean(profileCountry && (profile?.display_name || user.user_metadata?.full_name));
    const hasPhoneNumber = Boolean(profile?.phone?.trim());
    const needsPhoneNumber = phoneSetupRequested && !hasPhoneNumber;
    document.getElementById('summary-avatar').src = document.getElementById('profile-avatar').src;
    const coverImage = document.getElementById('summary-cover-image');
    coverImage.hidden = !coverImageLoaded;
    if (coverImageLoaded) coverImage.src = coverImageUrl;
    else coverImage.removeAttribute('src');
    const summaryFlag = document.getElementById('summary-flag');
    summaryFlag.hidden = !profileCountry;
    summaryFlag.textContent = countryFlag(profileCountry);
    summaryFlag.title = countryName(profileCountry);
    document.getElementById('summary-name').textContent = shownName;
    if (profile?.phone) {
      const tick = document.createElement('span');
      tick.className = 'verified-tick';
      tick.textContent = '✓';
      tick.title = 'Phone number added';
      document.getElementById('summary-name').appendChild(tick);
    }
    document.getElementById('summary-meta').textContent = [
      profile?.username && `@${profile.username}`,
      countryName(profileCountry)
    ].filter(Boolean).join(' · ') || 'Onchari Group member';
    document.getElementById('summary-role').hidden = profile?.role !== 'staff';
    editingProfile = (editingProfile && complete) || needsPhoneNumber;
    profilePhoneInput.required = needsPhoneNumber;
    if (needsPhoneNumber) {
      setStatus(
        document.getElementById('profile-status'),
        profileCountry
          ? 'Add your phone number to finish setting up your profile.'
          : 'Add your phone number and choose your country to finish setting up your profile.'
      );
    }
    document.getElementById('profile-summary').hidden = !complete || editingProfile;
    document.getElementById('profile-card').hidden = complete && !editingProfile;
    if (run !== renderRun) return;
    accountLoading.hidden = true;
    dashboard.hidden = false;
    if (needsPhoneNumber && phoneSetupFocusPending) {
      phoneSetupFocusPending = false;
      window.requestAnimationFrame(() => {
        document.getElementById('profile-card').scrollIntoView({
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
          block: 'start'
        });
      });
    }
    await Promise.all([renderBookings(), renderSaved(), renderChristmasGifts()]);
  };

  document.getElementById('profile-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const status = document.getElementById('profile-status');
    const username = document.getElementById('profile-username').value.trim();
    const { error } = await supabase.from('profiles').update({
      display_name: document.getElementById('profile-name').value.trim() || null,
      phone: document.getElementById('profile-phone').value.trim() || null,
      username: username || null,
      country: document.getElementById('profile-country').value
    }).eq('id', session.user.id);
    if (error) {
      setStatus(status, error.code === '23505' ? 'That username is already taken.' : error.message, true);
      return;
    }
    setStatus(status, 'Profile saved.');
    if (phoneSetupRequested) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
    editingProfile = false;
    await renderSession(session);
  });

  document.getElementById('edit-profile').addEventListener('click', () => {
    editingProfile = true;
    document.getElementById('profile-summary').hidden = true;
    document.getElementById('profile-card').hidden = false;
    setStatus(document.getElementById('profile-status'), '');
  });

  document.getElementById('share-profile-button')?.addEventListener('click', async () => {
    const button = document.getElementById('share-profile-button');
    try {
      if (navigator.share) {
        await navigator.share({ title: 'My Onchari Group profile', url: window.location.href });
      } else {
        await navigator.clipboard.writeText(window.location.href);
        button.textContent = 'Profile link copied';
        setTimeout(() => { button.textContent = 'Share profile'; }, 1800);
      }
    } catch (error) {
      if (error?.name !== 'AbortError') setStatus(dashboardStatus, 'Could not share the profile link.', true);
    }
  });

  const bindProfileImageUpload = (inputId, profileColumn, imagePrefix, successMessage) => {
    const input = document.getElementById(inputId);
    input.addEventListener('change', async () => {
      const file = input.files[0];
      const status = document.getElementById('profile-status');
      if (!file) return;
      if (file.size < 1 || file.size > 2 * 1024 * 1024) {
        setStatus(status, 'Choose a JPG, PNG or WebP image under 2 MB.', true);
        input.value = '';
        return;
      }
      const path = `${session.user.id}/${imagePrefix}-${Date.now()}.jpg`;
      try {
        setStatus(status, 'Checking and preparing photo…');
        const safeImage = await sanitizeRasterImage(file, {
          maxInputBytes: 2 * 1024 * 1024,
          maxOutputBytes: 2 * 1024 * 1024,
          maxDimension: imagePrefix === 'avatar' ? 1200 : 2400
        });
        setStatus(status, 'Uploading photo…');
        const { error: uploadError } = await supabase.storage.from('avatars').upload(path, safeImage, {
          contentType: 'image/jpeg',
          upsert: false
        });
        if (uploadError) throw uploadError;
        const { error: updateError } = await supabase.from('profiles').update({ [profileColumn]: path }).eq('id', session.user.id);
        if (updateError) {
          await supabase.storage.from('avatars').remove([path]);
          throw updateError;
        }
        input.value = '';
        setStatus(status, successMessage);
        await renderSession(session);
      } catch (error) {
        setStatus(status, error instanceof Error ? error.message : 'Could not upload this photo.', true);
        input.value = '';
      }
    });
  };

  bindProfileImageUpload('profile-avatar-input', 'avatar_path', 'avatar', 'Photo updated.');
  bindProfileImageUpload('profile-cover-input', 'cover_path', 'cover', 'Cover photo updated.');

  document.getElementById('google-sign-in').addEventListener('click', async () => {
    const button = document.getElementById('google-sign-in');
    button.disabled = true;
    setStatus(authStatus, 'Redirecting to Google…');
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: new URL('account.html', window.location.href).href }
      });
      if (error) {
        setStatus(authStatus, error.message, true);
        button.disabled = false;
      }
    } catch (error) {
      setStatus(authStatus, error instanceof Error ? error.message : 'Unable to start Google sign-in. Please try again.', true);
      button.disabled = false;
    }
  });

  document.getElementById('account-sign-out').addEventListener('click', async () => {
    sessionStorage.removeItem('og-chat-visitor');
    sessionStorage.removeItem('og-chat-visitor-consented');
    sessionStorage.removeItem('og-chat-session');
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) {
      setStatus(dashboardStatus, error.message, true);
      return;
    }
    // Reload so the nav chip, chat widget and cached state all reset.
    window.location.href = 'account.html';
  });

  conversationForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const body = conversationInput.value.trim();
    if (!body || !activeBooking || !session) return;
    const { error } = await supabase.from('booking_messages').insert({
      booking_id: activeBooking.id,
      owner_id: session.user.id,
      sender_id: session.user.id,
      sender_role: 'customer',
      body
    });
    if (error) {
      setStatus(dashboardStatus, error.message, true);
      return;
    }
    conversationInput.value = '';
    await renderMessages();
  });

  document.getElementById('close-conversation').addEventListener('click', async () => {
    conversation.hidden = true;
    activeBooking = null;
    if (messageChannel) await supabase.removeChannel(messageChannel);
    messageChannel = null;
  });

  if (!supabaseConfigured) {
    setupNotice.hidden = false;
    accountLoading.hidden = true;
    authPanel.hidden = true;
    return;
  }

  const callbackParams = new URLSearchParams(window.location.search);
  const callbackHash = new URLSearchParams(window.location.hash.slice(1));
  const callbackCode = callbackParams.get('code');
  const callbackError = callbackParams.get('error_description')
    || callbackHash.get('error_description')
    || callbackParams.get('error')
    || callbackHash.get('error');
  if (callbackCode) {
    authPanel.hidden = true;
    setStatus(authStatus, 'Completing Google sign-in…');
  }
  if (callbackError) {
    setStatus(authStatus, callbackError.replace(/\+/g, ' '), true);
    for (const key of ['error', 'error_code', 'error_description', 'error_uri']) {
      callbackParams.delete(key);
      callbackHash.delete(key);
    }
    const query = callbackParams.toString();
    const hash = callbackHash.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${hash ? `#${hash}` : ''}`);
  }

  supabase.auth.onAuthStateChange((_event, currentSession) => {
    window.setTimeout(() => renderSession(currentSession), 0);
  });

  const initializeSession = async () => {
    if (callbackCode) {
      const { error } = await supabase.auth.exchangeCodeForSession(callbackCode);
      if (error) {
        setStatus(authStatus, error.message, true);
        accountLoading.hidden = true;
        authPanel.hidden = false;
      }
      callbackParams.delete('code');
      const query = callbackParams.toString();
      const hash = callbackHash.toString();
      window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${hash ? `#${hash}` : ''}`);
    }

    const { data, error } = await supabase.auth.getSession();
    if (error) setStatus(authStatus, error.message, true);
    await renderSession(data.session);
  };

  initializeSession().catch((error) => {
    accountLoading.hidden = true;
    authPanel.hidden = false;
    setStatus(authStatus, error instanceof Error ? error.message : 'Unable to check your sign-in status. Please reload and try again.', true);
  });
});
