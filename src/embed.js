/*!
 * FoodBot embeds.
 *
 * Add an element where the widget should appear, then load this script once:
 *
 *   <div data-foodbot-embed="calculator"></div>
 *   <div data-foodbot-embed="recipe" data-recipe="jollof-rice"></div>
 *   <script src="https://foodbot.ng/embed.js" async></script>
 *
 * Optional attributes on the element:
 *   data-accent="3F6B4F"   accent colour, hex without the #
 *   data-ref="your-name"   your partner reference, added to links back to FoodBot
 *   data-mode="test"       shows a "Test mode" label while you are building
 */
(function () {
  'use strict';

  var script = document.currentScript;
  var origin = script && script.src ? new URL(script.src).origin : 'https://foodbot.ng';
  var frames = [];

  function buildUrl(element) {
    var kind = element.getAttribute('data-foodbot-embed');
    var path;
    if (kind === 'calculator') {
      path = '/embed/calculator';
    } else if (kind === 'recipe' && element.getAttribute('data-recipe')) {
      path = '/embed/recipe/' + encodeURIComponent(element.getAttribute('data-recipe'));
    } else {
      return null;
    }

    var url = new URL(path, origin);
    ['accent', 'ref', 'mode'].forEach(function (name) {
      var value = element.getAttribute('data-' + name);
      if (value) {
        url.searchParams.set(name, value);
      }
    });
    return url.toString();
  }

  function mount(element) {
    if (element.getAttribute('data-foodbot-mounted')) {
      return;
    }

    var url = buildUrl(element);
    if (!url) {
      return;
    }

    var frame = document.createElement('iframe');
    frame.src = url;
    frame.title = element.getAttribute('data-foodbot-embed') === 'recipe' ? 'FoodBot recipe' : 'FoodBot calorie calculator';
    frame.loading = 'lazy';
    frame.style.cssText = 'width:100%;max-width:520px;height:560px;border:0;display:block;';
    element.setAttribute('data-foodbot-mounted', 'true');
    element.appendChild(frame);
    frames.push(frame);
  }

  // The embed reports its height so the frame can fit its content.
  window.addEventListener('message', function (event) {
    if (event.origin !== origin || !event.data || event.data.type !== 'foodbot:resize') {
      return;
    }

    frames.forEach(function (frame) {
      if (frame.contentWindow === event.source) {
        frame.style.height = Math.max(200, Math.min(4000, Number(event.data.height) || 0)) + 'px';
      }
    });
  });

  function mountAll() {
    document.querySelectorAll('[data-foodbot-embed]').forEach(mount);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountAll);
  } else {
    mountAll();
  }
})();
