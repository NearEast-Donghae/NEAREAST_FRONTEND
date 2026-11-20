async (page) => {
  const results = [];
  for (const scenario of [
    { width: 1440, authenticated: false, reducedMotion: "no-preference" },
    { width: 390, authenticated: false, reducedMotion: "reduce" },
    { width: 1440, authenticated: true, reducedMotion: "no-preference" },
  ]) {
    const context = page.context();
    const check = page;
    await context.clearCookies();
    await check.setViewportSize({ width: scenario.width, height: 960 });
    await check.emulateMedia({ reducedMotion: scenario.reducedMotion });
    check.setDefaultTimeout(15000);
    const errors = [];
    const onError = (error) => errors.push(error.message);
    check.on("pageerror", onError);
    let userId;
    try {
      if (scenario.authenticated) {
        const credentials = {
          email: `map-navigation-qa-${Date.now()}@example.com`,
          password: `MapNavigation!${Date.now()}`,
        };
        const options = { headers: { Origin: "http://localhost:3000" } };
        const signup = await context.request.post("http://localhost:3000/api/backend/users", {
          ...options, data: { ...credentials, nickname: "지도전환검증" },
        });
        if (!signup.ok()) throw new Error(`Signup failed: ${signup.status()}`);
        userId = (await signup.json()).id;
        const login = await context.request.post("http://localhost:3000/api/backend/sessions", {
          ...options, data: credentials,
        });
        if (!login.ok()) throw new Error(`Login failed: ${login.status()}`);
      }
      await check.goto("http://localhost:3000");
      await check.getByRole("button", { name: "사진 지도 둘러보기" }).click();
      await check.locator("article.photo-card").first().waitFor();
      const navigation = check.getByRole("navigation", {
        name: scenario.width < 700 ? "모바일 주요 메뉴" : "주요 메뉴", exact: true,
      });
      for (let round = 0; round < 3; round++) {
        await navigation.getByRole("button", { name: "지도", exact: true }).click();
        const frame = check.frameLocator("iframe.concept-map-frame");
        await frame.locator(".map-art").waitFor();
        if (round === 1) {
          await frame.locator(".marker").first().press("Enter");
        }
        await navigation.getByRole("button", { name: "Neary", exact: true }).click();
        if (scenario.authenticated) {
          await check.getByRole("textbox", { name: "Neary에게 여행 요청" }).waitFor();
        } else {
          await check.getByRole("heading", { name: "Neary는 로그인 후 이용할 수 있어요" }).waitFor();
        }
        await navigation.getByRole("button", { name: "사진 탐색", exact: true }).click();
        await check.getByRole("heading", { name: "동해의 장면들." }).waitFor();
      }
      if (errors.length) throw new Error(errors.join("; "));
      results.push({ ...scenario, userId, transitions: 9, pageErrors: errors });
    } catch (error) {
      results.push({ ...scenario, userId, failure: String(error), pageErrors: errors,
        body: (await check.locator("body").innerText()).slice(-600) });
    } finally {
      check.off("pageerror", onError);
    }
  }
  return results;
}
