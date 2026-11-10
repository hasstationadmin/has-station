(() => {
  if (window.siteFeedbackStarted || !window.firebase?.apps?.length) return;
  window.siteFeedbackStarted = true;
  const auth = firebase.auth();
  let user = auth.currentUser, requestId = crypto.randomUUID(), busy = false;
  const button = document.createElement('button');
  button.className = 'site-feedback-button'; button.type = 'button'; button.hidden = !user;
  button.setAttribute('aria-label','Send feedback'); button.title = 'Feedback';
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 3v-3H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"/><path d="M7 11h.01M12 11h.01M17 11h.01"/></svg>';
  const dialog = document.createElement('dialog'); dialog.className = 'site-feedback-dialog';
  dialog.setAttribute('aria-labelledby','site-feedback-title');
  dialog.innerHTML = '<section data-feedback-entry><header><h2 id="site-feedback-title">Feedback</h2><button class="site-feedback-close" type="button" aria-label="Close feedback">×</button></header><p class="site-feedback-intro">Tell us your thoughts, issues, or suggestions.</p><form><fieldset><legend>Feedback type <span class="site-feedback-required">*</span></legend><div class="site-feedback-types"><label class="site-feedback-type"><input type="radio" name="type" value="issue" checked required>Issue / Bug</label><label class="site-feedback-type"><input type="radio" name="type" value="suggestion">Suggestion</label><label class="site-feedback-type"><input type="radio" name="type" value="request">Request</label><label class="site-feedback-type"><input type="radio" name="type" value="other">Other</label></div></fieldset><label class="site-feedback-label" for="feedback-subject">Title <span class="site-feedback-required">*</span></label><input id="feedback-subject" name="title" type="text" maxlength="120" placeholder="Briefly describe your feedback" required><label class="site-feedback-label" for="feedback-details" style="margin-top:18px">Details <span class="site-feedback-required">*</span></label><textarea id="feedback-details" name="details" maxlength="500" placeholder="Include the steps, impact, or your suggestion." required></textarea><output class="site-feedback-counter">0 / 500</output><label class="site-feedback-label" for="feedback-attachments">Attachments (optional)</label><label class="site-feedback-upload"><button type="button" data-feedback-select-files>Choose files</button><input id="feedback-attachments" type="file" hidden multiple accept="image/png,image/jpeg,image/webp,application/pdf" aria-label="Upload screenshots or PDFs"></label><p class="site-feedback-file-note">Up to 3 files, 5 MB total. PNG, JPEG, WebP or PDF.</p><p class="site-feedback-message" role="status" aria-live="polite"></p><footer><button type="button" data-feedback-cancel>Cancel</button><button type="submit" class="site-feedback-submit">Submit</button></footer></form></section><section class="site-feedback-success" data-feedback-success hidden><span class="site-feedback-check" aria-hidden="true">✓</span><h2 data-feedback-result>Feedback Submitted</h2><p data-feedback-result-message></p><button type="button" class="site-feedback-done">Done</button></section>';
  document.body.append(button,dialog);
  const form = dialog.querySelector('form');
  const message = dialog.querySelector('.site-feedback-message');
  const title = dialog.querySelector('#feedback-subject');
  const details = dialog.querySelector('#feedback-details');
  const files = dialog.querySelector('#feedback-attachments');
  const counter = dialog.querySelector('output');
  const fileButton = dialog.querySelector('[data-feedback-select-files]');
  fileButton.onclick = () => files.click();
  files.onchange = () => { fileButton.textContent = files.files.length ? files.files.length + ' file(s) selected' : 'Choose files'; };
  function close() { if (!busy) dialog.close(); }
  button.onclick = () => { if (user) dialog.showModal(); };
  dialog.querySelector('.site-feedback-close').onclick = close;
  dialog.querySelector('[data-feedback-cancel]').onclick = close;
  dialog.querySelector('.site-feedback-done').onclick = () => {
    dialog.close(); form.reset(); fileButton.textContent='Choose files'; counter.textContent = '0 / 500'; requestId = crypto.randomUUID();
    dialog.querySelector('[data-feedback-entry]').hidden = false;
    dialog.querySelector('[data-feedback-success]').hidden = true;
  };
  dialog.addEventListener('cancel',event => { if (busy) event.preventDefault(); });
  details.oninput = () => { counter.textContent = details.value.length + ' / 500'; };
  const readFile = file => new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({name:file.name,type:file.type,data:String(reader.result).split(',')[1]});
    reader.onerror = () => reject(Error('Unable to read the attachment. Please choose the file again.'));
    reader.readAsDataURL(file);
  });
  form.onsubmit = async event => {
    event.preventDefault();
    if (busy || !user) return;
    const selected = [...files.files];
    if (selected.length > 3 || selected.reduce((sum,file)=>sum+file.size,0) > 5*1024*1024) { message.textContent = 'Attach up to 3 files totaling 5 MB.'; return; }
    if (selected.some(file=>!['image/png','image/jpeg','image/webp','application/pdf'].includes(file.type))) { message.textContent = 'Choose PNG, JPEG, WebP or PDF files.'; return; }
    const submittingUser = user;
    busy = true; message.textContent = 'Sending your feedback…';
    dialog.querySelectorAll('button,input,textarea').forEach(control=>control.disabled=true);
    try {
      const attachments = await Promise.all(selected.map(readFile));
      const response = await fetch('/feedback-api',{method:'POST',cache:'no-store',signal:AbortSignal.timeout(60000),headers:{Authorization:'Bearer '+await submittingUser.getIdToken(),'Content-Type':'application/json'},body:JSON.stringify({id:requestId,type:form.querySelector('[name=type]:checked').value,title:title.value,details:details.value,page:location.pathname,attachments})});
      const result = await response.json();
      if (!response.ok) throw Error(result.error || 'Unable to send feedback. Please retry.');
      if (user !== submittingUser) return;
      dialog.querySelector('[data-feedback-entry]').hidden = true;
      dialog.querySelector('[data-feedback-success]').hidden = false;
      dialog.querySelector('[data-feedback-result]').textContent = result.status === 'sent' ? 'Feedback Submitted' : 'Feedback Received';
      dialog.querySelector('[data-feedback-result-message]').textContent = result.status === 'sent' ? 'Thank you! Your feedback has been emailed to the site administrator.' : 'Your feedback has been saved. The email is queued and will be retried automatically.';
      message.textContent = '';
    } catch (error) { message.textContent = error.name === 'TimeoutError' ? 'Delivery is taking longer than expected. Submit again to check the same feedback.' : error.message; }
    finally { busy=false;dialog.querySelectorAll('button,input,textarea').forEach(control=>control.disabled=false); }
  };
  auth.onAuthStateChanged(current => {
    if (user?.uid !== current?.uid) {
      dialog.close(); form.reset(); fileButton.textContent='Choose files'; requestId=crypto.randomUUID(); counter.textContent='0 / 500'; message.textContent='';
      dialog.querySelector('[data-feedback-entry]').hidden=false;dialog.querySelector('[data-feedback-success]').hidden=true;
    }
    user=current;button.hidden=!current;
  });
})();
