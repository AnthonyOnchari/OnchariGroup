const includesAny = (text, terms) => terms.some((term) => text.includes(term));

export function getAssistantReply(question) {
  const text = String(question ?? '').toLocaleLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').trim();

  if (!text) return null;

  if (/^(?:just saying (?:hi|hello)|just wanted to say (?:hi|hello))[.! ]*$/.test(text)) {
    return "Hi back! I'm M100, the chatbot assistant for Onchari Group. I'm here if you want to explore a service or get a project started.";
  }

  if (/^(?:hi|hello|hey|hiya|howdy)(?: there)?[.! ]*$/.test(text)) {
    return "Hey! I'm M100, the chatbot assistant for Onchari Group. What can I help you with today?";
  }

  if (/^(?:(?:i am|i'm|i was|was) )?(?:just )?(?:walking by|passing by|browsing|looking around)[.! ]*$/.test(text)) {
    return "No worries—thanks for stopping by. Feel free to look around; I'm here if something catches your interest.";
  }

  if (includesAny(text, ['something different from work', 'different from work', 'something else to talk about', 'anything else to talk about', 'not about work'])) {
    return "Of course—we don't have to talk about work. What's on your mind?";
  }

  if (includesAny(text, ['what is your name', "what's your name"])) {
    return "My name is M100. I'm the chatbot assistant for Onchari Group.";
  }

  if (includesAny(text, ['m100', 'are you human', 'are you a human', 'are you a person', 'are you real', 'are you an ai', 'are you a bot', 'who are you'])) {
    return "I'm M100, the chatbot assistant for Onchari Group. I'm not a human; I can answer questions about the company and its services.";
  }

  if (includesAny(text, ['price', 'cost', 'how much', 'pricing', 'rate', 'package', 'exact price'])) {
    return 'Pricing depends on the scope of the project, including the service and deliverables. The team reviews your request and provides a quote or estimate; I do not have a current price list to give an exact price.';
  }

  if (includesAny(text, ['payment', 'pay online', 'paying'])) {
    return 'The website does not process payments directly. After you accept an estimate, staff issues an invoice and records payment after verifying it; the receipt is then available in your account.';
  }

  if (includesAny(text, ['contact', 'email', 'phone', 'reach you', 'reach the team', 'number'])) {
    return 'You can reach Onchari Group at oncharigroup@gmail.com or +254 750 600 715.';
  }

  if (includesAny(text, ['account', 'my booking', 'my bookings', 'my invoice', 'my receipt', 'my files'])) {
    return 'Your account can show your bookings, project messages, estimates, invoices, receipts, and shared files. Sign in to view the information available for your projects.';
  }

  if (includesAny(text, ['booking request', 'book a', 'booking', 'after i send', 'project process', 'how does the process', 'what happens after', 'invoice', 'receipt'])) {
    return 'After you send a booking request, the team reviews your brief and follows up with a quote or estimate. If you accept it, staff can issue an invoice and add the receipt and project files to your account.';
  }

  if (includesAny(text, ['where', 'location', 'based', 'nairobi', 'kenya', 'remotely', 'remote'])) {
    return 'Onchari Group is based in Utawala, Nairobi, Kenya, and can work with clients remotely.';
  }

  if (includesAny(text, ['service', 'offer', 'website', 'web design', 'photography', 'photo', 'videography', 'video', 'property', 'real estate', 'app development', 'logo', 'poster', 'graphic design', 'branding', 'social media'])) {
    return 'Onchari Group offers website design, photography, videography, property marketing, app development, logo and poster design, graphic design, branding, social media growth, and custom digital projects.';
  }

  if (includesAny(text, ['about onchari', 'what is onchari', 'about us', 'company', 'founder', 'owner', 'anthony onchari', 'who created', 'who made', 'years of experience'])) {
    return 'Onchari Group is a creative and digital company led by founder Anthony Onchari in Utawala, Nairobi, Kenya. It works with businesses, creators, and personal projects on digital and visual services.';
  }

  return null;
}
