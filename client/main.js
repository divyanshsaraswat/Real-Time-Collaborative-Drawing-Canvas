'use strict';

(function () {
  // Initialize Lucide icons when DOM is ready
  function initLucide() {
    if (typeof lucide !== 'undefined') {
      lucide.createIcons();
    } else {
      // Retry if Lucide hasn't loaded yet
      setTimeout(initLucide, 100);
    }
  }

  // Wait for DOM to be ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLucide);
  } else {
    initLucide();
  }

  // Ensure width slider value is displayed
  const widthInput = document.getElementById('width');
  const widthValue = document.getElementById('widthValue');
  if (widthInput && widthValue) {
    widthValue.textContent = widthInput.value;
  }
})();


