/*
 * Shio/element distribution table for the family currently stored in this
 * browser. Data is normalized through FamilyTree so legacy records and
 * Imlek-sensitive birth dates use the same shio calculation as the app.
 */
document.addEventListener('DOMContentLoaded', () => {
  const animals = window.ShioModule.SHIO_ANIMALS;
  const elements = Object.values(window.ShioModule.SHIO_ELEMENTS)
    .sort((a, b) => a.index - b.index);
  console.log(elements);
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
    corner.textContent = 'Statistik';
    headerRow.appendChild(corner);
    const corner1 = document.createElement('th');
    corner1.scope = 'col';
    corner1.textContent = 'Shio';
    headerRow.appendChild(corner1);

    const headerRowCtr = document.createElement('tr');
    const corner2 = document.createElement('th');
    corner2.scope = 'col';
    corner2.textContent = 'Elemen';
    headerRowCtr.appendChild(corner2);
    const corner3 = document.createElement('th');
    corner3.scope = 'col';
    corner3.textContent = 'Total';
    headerRowCtr.appendChild(corner3);

    animals.forEach(animal => {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = animal.name;
      headerRow.appendChild(th);
    });
    header.appendChild(headerRow);

    animals.forEach(animal => {
      const thCtr = document.createElement('th');
      thCtr.scope = 'col';
      let countAnimals = 0;
      elements.forEach(element => {
        countAnimals += counts[element.index][animal.index];
      });
      thCtr.textContent = countAnimals;
      headerRowCtr.appendChild(thCtr);
    });
    header.appendChild(headerRowCtr);


    const body = document.createElement('tbody');
    elements.forEach(element => {
      const row = document.createElement('tr');
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.textContent = `${element.name} ${element.icon}`;
      row.appendChild(heading);
      const headingCtr = document.createElement('th');
      headingCtr.scope = 'row';
      let countElement = 0;
      animals.forEach(animal => {
        countElement += counts[element.index][animal.index];
      });
      headingCtr.textContent = countElement;
      headingCtr.style.minWidth = '0px';
      headingCtr.style.textAlign = 'center';
      row.appendChild(headingCtr);

      animals.forEach(animal => {
        const cell = document.createElement('td');
        const count = counts[element.index][animal.index];
        // Keep zero-count intersections visually empty, as requested.
        cell.textContent = count === 0 ? '' : String(count);
        cell.style.backgroundColor = count === 0 ? '' : element.bg;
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
