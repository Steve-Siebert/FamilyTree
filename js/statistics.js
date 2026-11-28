/*
 * Shio/element distribution table for the family currently stored in this
 * browser. Data is normalized through FamilyTree so legacy records and
 * Imlek-sensitive birth dates use the same shio calculation as the app.
 */
document.addEventListener('DOMContentLoaded', () => {
  const animals = window.ShioModule.SHIO_ANIMALS;
  const elements = Object.values(window.ShioModule.SHIO_ELEMENTS)
    .sort((a, b) => a.index - b.index);
  const button = document.getElementById('btn-statistics');
  const modal = document.getElementById('statistics-modal');
  const closeButton = document.getElementById('btn-close-statistics');
  const table = document.getElementById('statistics-table');

  if (!button || !modal || !closeButton || !table) return;

  function renderStatistics() {
    const storedPeople = window.StorageModule.loadFromStorage() || [];
    const people = new window.FamilyTree(storedPeople).getAll();
    const counts = Array.from({ length: elements.length }, () =>
      Array(animals.length).fill(0)
    );

    people.forEach(person => {
      const animalIndex = person.shio && person.shio.animalIndex;
      const elementIndex = person.shio && person.shio.elementIndex;
      if (
        Number.isInteger(animalIndex) && animalIndex >= 0 && animalIndex < animals.length &&
        Number.isInteger(elementIndex) && elementIndex >= 0 && elementIndex < elements.length
      ) {
        counts[elementIndex][animalIndex] += 1;
      }
    });

    const header = document.createElement('thead');
    const headerRow = document.createElement('tr');
    const corner = document.createElement('th');
    corner.scope = 'col';
    corner.textContent = 'Elemen / Shio';
    headerRow.appendChild(corner);

    animals.forEach(animal => {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = animal.name;
      headerRow.appendChild(th);
    });
    header.appendChild(headerRow);

    const body = document.createElement('tbody');
    elements.forEach(element => {
      const row = document.createElement('tr');
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.textContent = `${element.icon} ${element.name}`;
      row.appendChild(heading);

      animals.forEach(animal => {
        const cell = document.createElement('td');
        const count = counts[element.index][animal.index];
        // Keep zero-count intersections visually empty, as requested.
        cell.textContent = count === 0 ? '' : String(count);
        row.appendChild(cell);
      });
      body.appendChild(row);
    });

    table.replaceChildren(header, body);
  }

  function openStatistics() {
    renderStatistics();
    modal.classList.add('active');
    closeButton.focus();
  }

  function closeStatistics() {
    modal.classList.remove('active');
    button.focus();
  }

  button.addEventListener('click', openStatistics);
  closeButton.addEventListener('click', closeStatistics);
  modal.addEventListener('click', event => {
    if (event.target === modal) closeStatistics();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && modal.classList.contains('active')) {
      closeStatistics();
    }
  });
});
