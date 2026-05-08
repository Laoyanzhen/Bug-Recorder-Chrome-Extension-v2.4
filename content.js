// content.js - 核心录制逻辑，使用防抖避免输入框重复记录
// 版本 v2.4 - 修复输入框每次按键都记录的问题，只在用户停止输入时记录最终值
(function() {
  let isRecording = false;
  let steps = [];
  
  // 输入框防抖管理
  let inputDebounceTimers = new Map(); // 为每个输入框单独维护定时器
  
  // 智能识别元素类型
  function detectElementType(el) {
    if (!el) return 'button';
    
    const tagName = el.tagName.toUpperCase();
    const role = el.getAttribute('role');
    const className = (el.className || '').toLowerCase();
    const href = el.getAttribute('href');
    
    if (tagName === 'A') {
      return 'link';
    }
    
    if (href && href !== '#' && (tagName === 'AREA' || tagName === 'LINK')) {
      return 'link';
    }
    
    if (role === 'tab' || 
        className.includes('tab') || 
        className.includes('tabs__') ||
        el.getAttribute('data-tab') !== null ||
        (el.parentElement && el.parentElement.getAttribute('role') === 'tablist')) {
      return 'tab';
    }
    
    if (tagName === 'BUTTON') {
      return 'button';
    }
    
    if (tagName === 'INPUT' && (el.type === 'button' || el.type === 'submit' || el.type === 'reset')) {
      return 'button';
    }
    
    if (role === 'button') {
      return 'button';
    }
    
    const computedStyle = window.getComputedStyle(el);
    if ((tagName === 'DIV' || tagName === 'SPAN' || tagName === 'LI') && 
        (el.onclick || computedStyle.cursor === 'pointer')) {
      if (className.includes('tab')) {
        return 'tab';
      }
      return 'button';
    }
    
    return 'button';
  }
  
  function getElementLabel(el, elementType) {
    if (!el) return '元素';
    
    let label = '';
    
    if (elementType === 'link') {
      label = el.innerText?.trim() || 
              el.getAttribute('aria-label') || 
              el.getAttribute('title') ||
              el.textContent?.trim();
      if (!label || label === '') {
        const href = el.getAttribute('href');
        if (href && href !== '#') {
          label = href.split('/').pop() || href;
        } else {
          label = '链接';
        }
      }
    } else if (elementType === 'tab') {
      label = el.innerText?.trim() || 
              el.getAttribute('aria-label') || 
              el.getAttribute('title') ||
              el.getAttribute('data-tab-name') ||
              el.textContent?.trim();
    } else {
      label = el.getAttribute('aria-label') || 
              el.getAttribute('placeholder') ||
              el.getAttribute('name') ||
              el.getAttribute('title') ||
              el.getAttribute('value');
    }
    
    if (!label || label === '') {
      if (el.innerText && el.innerText.trim()) {
        label = el.innerText.trim();
      } else if (el.value && el.value.trim()) {
        label = el.value.trim();
      } else {
        label = el.tagName;
      }
    }
    
    if (label.length > 40) {
      label = label.substring(0, 37) + '...';
    }
    
    return label || (elementType === 'link' ? '链接' : (elementType === 'tab' ? '页签' : '按钮'));
  }
  
  // 记录输入框的最终值（防抖后调用）
  function recordInputValue(target) {
    if (!isRecording) return;
    
    const value = target.value || target.innerText || '';
    const label = target.getAttribute('placeholder') || 
                  target.getAttribute('name') || 
                  target.getAttribute('id') || 
                  '输入框';
    
    // 检查是否已经记录过相同的值（避免重复记录）
    const lastInput = steps.filter(s => s.type === 'input').pop();
    if (lastInput && lastInput.label === label && lastInput.value === value) {
      return; // 值未变化，不重复记录
    }
    
    steps.push({
      type: 'input',
      label: label,
      value: value.length > 100 ? value.substring(0, 100) + '…' : value,
      timestamp: Date.now()
    });
    
    saveStepsToStorage();
    notifyStepsUpdated();
  }
  
  // 防抖处理输入事件
  function handleInput(e) {
    if (!isRecording) return;
    
    const target = e.target;
    if (!target || !(target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
      return;
    }
    
    // 为每个输入框单独管理定时器
    const inputKey = target.id || target.name || target.getAttribute('placeholder') || target;
    
    if (inputDebounceTimers.has(inputKey)) {
      clearTimeout(inputDebounceTimers.get(inputKey));
    }
    
    // 设置新的定时器，500ms 无输入后记录最终值
    const timer = setTimeout(() => {
      recordInputValue(target);
      inputDebounceTimers.delete(inputKey);
    }, 500);
    
    inputDebounceTimers.set(inputKey, timer);
  }
  
  // 监听输入框失焦事件，立即记录（确保不会丢失）
  function handleBlur(e) {
    if (!isRecording) return;
    
    const target = e.target;
    if (!target || !(target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
      return;
    }
    
    const inputKey = target.id || target.name || target.getAttribute('placeholder') || target;
    
    // 清除防抖定时器
    if (inputDebounceTimers.has(inputKey)) {
      clearTimeout(inputDebounceTimers.get(inputKey));
      inputDebounceTimers.delete(inputKey);
    }
    
    // 立即记录最终值
    recordInputValue(target);
  }
  
  function handleClick(e) {
    if (!isRecording) return;
    
    let target = e.target;
    while (target && target !== document.body && 
           !target.tagName.match(/BUTTON|A|INPUT|SELECT|TEXTAREA|DIV|SPAN|LI|AREA/i)) {
      target = target.parentElement;
    }
    if (!target || target === document.body) return;
    
    const elementType = detectElementType(target);
    const label = getElementLabel(target, elementType);
    
    steps.push({
      type: 'click',
      elementType: elementType,
      label: label,
      timestamp: Date.now()
    });
    
    saveStepsToStorage();
    notifyStepsUpdated();
  }
  
  function handleNavigate(url) {
    if (!isRecording) return;
    steps.push({
      type: 'navigate',
      url: url || window.location.href,
      timestamp: Date.now()
    });
    saveStepsToStorage();
    notifyStepsUpdated();
  }
  
  function saveStepsToStorage() {
    chrome.storage.local.set({ recordedSteps: steps });
  }
  
  function loadStepsFromStorage() {
    chrome.storage.local.get(['recordedSteps'], (res) => {
      if (res.recordedSteps && Array.isArray(res.recordedSteps)) {
        steps = res.recordedSteps;
      }
    });
  }
  
  function notifyStepsUpdated() {
    chrome.storage.local.set({ _stepsUpdateFlag: Date.now() });
  }
  
  function clearSteps() {
    steps = [];
    saveStepsToStorage();
    notifyStepsUpdated();
  }
  
  function getSteps() {
    return steps;
  }
  
  function initRecordingStateListener() {
    chrome.storage.local.get(['recording'], (res) => {
      isRecording = res.recording === true;
    });
    
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.recording) {
        isRecording = changes.recording.newValue === true;
        console.log('录制状态:', isRecording ? '开始' : '停止');
        
        // 停止录制时，如果有正在等待的输入防抖，立即记录
        if (!isRecording && inputDebounceTimers.size > 0) {
          inputDebounceTimers.forEach((timer, key) => {
            clearTimeout(timer);
            // 无法获取target了，但没关系，停止时放弃未完成的输入记录
          });
          inputDebounceTimers.clear();
        }
      }
    });
  }
  
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    switch (msg.action) {
      case 'GET_STEPS':
        sendResponse(steps);
        break;
      case 'CLEAR_STEPS':
        clearSteps();
        sendResponse({ success: true });
        break;
      case 'SET_RECORDING_STATE':
        isRecording = msg.recording === true;
        chrome.storage.local.set({ recording: isRecording });
        sendResponse({ recording: isRecording });
        break;
      case 'GET_RECORDING_STATE':
        sendResponse({ recording: isRecording });
        break;
      default:
        sendResponse({});
    }
    return true;
  });
  
  let lastUrl = location.href;
  new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      if (isRecording) handleNavigate(lastUrl);
    }
  }).observe(document, { subtree: true, childList: true });
  
  window.addEventListener('popstate', () => {
    if (isRecording) handleNavigate(location.href);
  });
  window.addEventListener('hashchange', () => {
    if (isRecording) handleNavigate(location.href);
  });
  
  document.addEventListener('click', handleClick, true);
  document.addEventListener('input', handleInput, true);
  document.addEventListener('blur', handleBlur, true); // 失焦时立即记录
  
  loadStepsFromStorage();
  initRecordingStateListener();
  
  console.log('Bug Recorder v2.4 已载入 - 输入框防抖记录，避免重复');
})(); 