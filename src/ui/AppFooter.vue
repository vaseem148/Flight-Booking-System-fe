<template>
  <footer class="dark">
    <div class="wrap">
      <p>
        <b>Sama is not an airline.</b> The airports, the sun, the moon and the mountains are real. The flights, the prices and the
        bank are made up, and no card is ever charged.
      </p>
      <nav aria-label="More">
        <a href="https://github.com/vaseem148/Flight-Booking-System-be">Server, in Rust</a>
        <a href="https://github.com/vaseem148/Flight-Booking-System-fe">Web app, in Vue</a>
        <RouterLink to="/desk">Operations</RouterLink>
        <RouterLink to="/sales">Sales</RouterLink>
      </nav>
    </div>
  </footer>
</template>

<style scoped>
footer {
  margin-top: 5rem;
  padding: 2.6rem 0;
  background: var(--night);
  color: var(--mist);
}
.wrap {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 1.2rem 3rem;
}
p {
  max-width: 34rem;
}
b {
  color: #fff;
}
nav {
  display: flex;
  flex-wrap: wrap;
  align-items: start;
  gap: 0.3rem 1.5rem;
}
a {
  padding: 0.35rem 0;
  font-weight: 600;
}
</style>
