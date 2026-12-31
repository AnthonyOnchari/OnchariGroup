import { supabase, supabaseConfigured } from './supabase-client.js';

document.addEventListener('DOMContentLoaded', () => {
  const signInPanel = document.getElementById('contact-signin-panel');
  const composerPanel = document.getElementById('contact-composer-panel');
  const signInButton = document.getElementById('contact-google-signin');
  const changeAccountButton = document.getElementById('contact-change-account');
  const signInStatus = document.getElementById('contact-signin-status');
  const userEmail = document.getElementById('contact-user-email');
  const history = document.getElementById('contact-message-history');
  const form = document.getElementById('contact-message-form');
  const messageInput = document.getElementById('contact-message-input');
  const messageStatus = document.getElementById('contact-message-status');

  let session = null;
  let messageChannel = null;
  let sessionVersion = 0;

  const setStatus = (element, message, isError = false) => {
    element.textContent = message;
    element.classList.toggle('is-error', isError);
  };

  const formatMessageTime = (value) => new Intl.DateTimeFormat('en-KE', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(value));

  const renderMessages = (rows) => {
    history.replaceChildren();
    if (!rows.length) {
      const empty = document.createElement('p');
      empty.className = 'account-empty-note';
      empty.textContent = 'No messages yet. Send us a message here.';
      history.appendChild(empty);
      return;
    }

    rows.forEach((row) => {
      const message = document.createElement('article');
      message.className = `conversation-message ${row.sender_role === 'customer' ? 'from-customer' : 'from-staff'}`;
      const sender = document.createElement('span');
      sender.className = 'conversation-sender';
      if (row.sender_role === 'customer') {
        sender.textContent = 'You';
      } else {
        const avatar = document.createElement('span');
        avatar.className = 'conversation-sender-avatar';
        avatar.setAttribute('aria-hidden', 'true');
        avatar.textContent = 'OG';
        const name = document.createElement('strong');
        name.className = 'conversation-sender-name';
        name.textContent = 'Onchari Group Support';
        sender.append(avatar, name);
      }
      const body = document.createElement('p');
      body.textContent = row.body;
      const time = document.createElement('time');
      time.dateTime = row.created_at;
      time.textContent = formatMessageTime(row.created_at);
      message.append(sender, body, time);
      history.appendChild(message);
    });
    history.scrollTop = history.scrollHeight;
  };

  const loadMessages = async (activeSession, version) => {
    const { data, error } = await supabase
      .from('contact_messages')
      .select('id, sender_role, body, created_at, customer_read_at')
      .eq('user_id', activeSession.user.id)
      .order('created_at', { ascending: true })
      .limit(500);
    if (version !== sessionVersion) return;
    if (error) {
      setStatus(messageStatus, `Could not load messages: ${error.message}`, true);
      return;
    }

    renderMessages(data || []);
    const hasUnreadReplies = (data || []).some((row) => row.sender_role === 'staff' && !row.customer_read_at);
    if (hasUnreadReplies) {
      const { error: readError } = await supabase
        .from('contact_messages')
        .update({ customer_read_at: new Date().toISOString() })
        .eq('user_id', activeSession.user.id)
        .eq('sender_role', 'staff')
        .is('customer_read_at', null);
      if (readError) setStatus(messageStatus, `Messages loaded, but replies could not be marked read: ${readError.message}`, true);
      else setStatus(messageStatus, 'You are viewing the latest replies.');
    } else {
      setStatus(messageStatus, '');
    }
  };

  const renderSession = async (currentSession) => {
    const version = ++sessionVersion;
    session = currentSession?.user ? currentSession : null;
    if (messageChannel) {
      await supabase.removeChannel(messageChannel);
      messageChannel = null;
    }

    const signedIn = Boolean(session);
    signInPanel.hidden = signedIn;
    composerPanel.hidden = !signedIn;
    if (!signedIn) {
      history.replaceChildren();
      setStatus(signInStatus, '');
      return;
    }

    userEmail.textContent = session.user.email || 'Google account';
    await loadMessages(session, version);
    if (version !== sessionVersion || !session) return;
    messageChannel = supabase
      .channel(`contact-customer-${session.user.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'contact_messages',
        filter: `user_id=eq.${session.user.id}`
      }, () => loadMessages(session, version))
      .subscribe();
  };

  const signInWithGoogle = async () => {
    if (!supabaseConfigured || !supabase) {
      setStatus(signInStatus, 'Sign-in is not configured for this environment. Add the Supabase URL and public anon key to .env.local, then restart the site.', true);
      return;
    }
    signInButton.disabled = true;
    setStatus(signInStatus, 'Opening Google account selection…');
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}${window.location.pathname}`,
          queryParams: { prompt: 'select_account' }
        }
      });
      if (error) throw error;
    } catch (error) {
      signInButton.disabled = false;
      setStatus(signInStatus, `Could not sign in: ${error instanceof Error ? error.message : 'Unexpected authentication error.'}`, true);
    }
  };

  signInButton.addEventListener('click', signInWithGoogle);
  changeAccountButton.addEventListener('click', async () => {
    changeAccountButton.disabled = true;
    const { error } = await supabase.auth.signOut();
    if (error) {
      changeAccountButton.disabled = false;
      setStatus(messageStatus, `Could not switch accounts: ${error.message}`, true);
      return;
    }
    await signInWithGoogle();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const body = messageInput.value.trim();
    if (!session?.user || !body) return;

    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    setStatus(messageStatus, 'Sending message…');
    const { error } = await supabase.from('contact_messages').insert({
      user_id: session.user.id,
      sender_id: session.user.id,
      sender_role: 'customer',
      body
    });
    submitButton.disabled = false;
    if (error) {
      setStatus(messageStatus, `Could not send message: ${error.message}`, true);
      return;
    }

    messageInput.value = '';
    setStatus(messageStatus, 'Message sent.');
    await loadMessages(session, sessionVersion);
  });

  if (!supabaseConfigured || !supabase) {
    signInButton.disabled = true;
    setStatus(signInStatus, 'Sign-in is not available right now.', true);
    return;
  }

  supabase.auth.onAuthStateChange((_event, currentSession) => {
    window.setTimeout(() => renderSession(currentSession), 0);
  });
  supabase.auth.getSession().then(({ data, error }) => {
    if (error) setStatus(signInStatus, `Could not check sign-in: ${error.message}`, true);
    else renderSession(data.session);
  });
});
