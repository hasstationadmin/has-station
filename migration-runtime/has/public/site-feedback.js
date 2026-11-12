(() => {
 if(window.siteFeedbackStarted||!window.firebase?.apps?.length)return;
 window.siteFeedbackStarted=true;
 const auth=firebase.auth(),link=document.createElement('a');
 link.className='site-feedback-button';link.href='https://wa.me/16268891216';link.target='_blank';link.rel='noopener noreferrer';link.hidden=!auth.currentUser;
 link.setAttribute('aria-label','Contact support on WhatsApp');link.title='Contact support';
 link.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 3v-3H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"/><path d="M7 11h.01M12 11h.01M17 11h.01"/></svg>';
 document.body.append(link);auth.onAuthStateChanged(user=>{link.hidden=!user;});
})();
