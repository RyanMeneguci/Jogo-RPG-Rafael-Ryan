import './style.css';
import { sessao } from './api';
import { telaConta } from './telas/conta';
import { telaPersonagens } from './telas/personagens';

if (sessao.token) void telaPersonagens();
else telaConta();
